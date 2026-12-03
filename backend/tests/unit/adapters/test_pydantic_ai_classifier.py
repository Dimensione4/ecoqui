import asyncio
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from ecoqui.adapters.outbound.ai.pydantic_ai_classifier import (
    SYSTEM_PROMPT,
    ClassificationOutput,
    PydanticAiClassifier,
)
from ecoqui.adapters.outbound.imaging import CleanImage
from ecoqui.domain.reports.waste import Packaging, Volume, WasteCategory


class FakeAgent:
    def __init__(self, output=None, error=None, delay=0.0):
        self.output, self.error, self.delay = output, error, delay
        self.prompts = []

    async def run(self, prompt):
        self.prompts.append(prompt)
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.error:
            raise self.error
        return SimpleNamespace(output=self.output)


def passthrough(data: bytes) -> CleanImage:
    return CleanImage(data=b"CLEAN:" + data, width=1, height=1)


def output(**overrides):
    base = dict(
        category=WasteCategory.PLASTIC,
        confidence=0.8,
        volume=Volume.SMALL,
        packaging=Packaging.BAGGED,
        labels=["sacchetto"],
    )
    return ClassificationOutput(**{**base, **overrides})


def classify(agent, images=(b"raw",), hint="", **kw):
    clf = PydanticAiClassifier(agent=agent, sanitizer=passthrough, **kw)
    return asyncio.run(clf.classify(list(images), hint=hint))


def test_maps_output_one_to_one_on_classification():
    result = classify(FakeAgent(output()))
    assert result.category is WasteCategory.PLASTIC
    assert result.confidence == 0.8
    assert result.volume is Volume.SMALL
    assert result.packaging is Packaging.BAGGED
    assert result.labels == ("sacchetto",)
    assert result.by_human is False
    assert "gemini-flash-lite" in result.model_version


def test_sends_only_sanitized_images_and_never_the_user_hint():
    agent = FakeAgent(output())
    classify(agent, images=[b"a", b"b"], hint="Via Roma 5, chiamare Mario 333 1234567")

    (prompt,) = agent.prompts
    # Con pydantic-ai installato le immagini arrivano come BinaryContent, non come bytes.
    sent = [getattr(part, "data", part) for part in prompt[1:]]
    assert sent == [b"CLEAN:a", b"CLEAN:b"]
    assert all("Mario" not in str(part) and "Roma" not in str(part) for part in prompt)


def test_hazard_keywords_force_hazardous_even_if_model_says_otherwise():
    result = classify(FakeAgent(output(labels=["lastra ondulata", "possibile Amianto"])))
    assert result.category is WasteCategory.HAZARDOUS


def test_provider_errors_and_timeouts_propagate_so_service_can_degrade():
    with pytest.raises(ConnectionError):
        classify(FakeAgent(error=ConnectionError("giu")))
    with pytest.raises(TimeoutError):
        classify(FakeAgent(output(), delay=1), timeout_s=0.01)


def test_requires_images_and_caps_their_number():
    with pytest.raises(ValueError, match="immagine"):
        classify(FakeAgent(output()), images=[])
    agent = FakeAgent(output())
    classify(agent, images=[b"x"] * 9)
    assert len(agent.prompts[0]) == 1 + 5


def test_output_model_rejects_out_of_range_values():
    with pytest.raises(ValidationError):
        output(confidence=1.5)
    with pytest.raises(ValidationError):
        output(category="not-a-category")


def test_prompt_contains_the_safety_rules():
    assert "hazardous" in SYSTEM_PROMPT
    assert "amianto" in SYSTEM_PROMPT.lower()
    assert "NON identificare" in SYSTEM_PROMPT


def test_summary_is_mapped_cleaned_and_capped():
    result = classify(FakeAgent(output(summary="  Sacchi di plastica\ne un materasso  ")))
    assert result.summary == "Sacchi di plastica e un materasso"
    assert classify(FakeAgent(output(summary="x" * 400))).summary == "x" * 140
    assert classify(FakeAgent(output())).summary is None  # il modello non l'ha fornita


def test_prompt_asks_for_a_short_summary_and_version_is_bumped():
    assert "summary" in SYSTEM_PROMPT and "140" in SYSTEM_PROMPT
    assert classify(FakeAgent(output())).model_version.endswith("#prompt-v2")
