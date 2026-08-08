"""Cost calculation tests (VOICE-005)."""
import pytest
from pydantic import ValidationError

from app.routers.voice import CostRecordRequest
from app.voice.cost import calculate_estimate, record_cost


def test_calculate_estimate():
    result = calculate_estimate(30)
    assert result["per_minute"] == 0.30
    assert result["min_cost"] == 7.2
    assert result["max_cost"] == 10.8


def test_record_cost_realtime():
    row = record_cost("session-1", audio_duration_seconds=60, transport="realtime_api")
    assert row["cost_usd"] == 0.3
    assert row["transport"] == "realtime_api"
    assert row["audio_duration_seconds"] == 60


def test_record_cost_gateway():
    row = record_cost("session-1", tokens_in=100, tokens_out=200, transport="gateway")
    assert row["transport"] == "gateway"
    assert row["audio_duration_seconds"] == 0


def test_record_cost_clamps_duration_to_max():
    row = record_cost("session-1", audio_duration_seconds=999999, transport="realtime_api")
    assert row["audio_duration_seconds"] == 3600.0
    assert row["cost_usd"] == pytest.approx(18.0)


def test_record_cost_clamps_negative_values():
    row = record_cost(
        "session-1",
        tokens_in=-50,
        tokens_out=-20,
        audio_duration_seconds=-10,
        transport="realtime_api",
    )
    assert row["tokens_in"] == 0
    assert row["tokens_out"] == 0
    assert row["audio_duration_seconds"] == 0.0
    assert row["cost_usd"] == 0.0


def test_record_cost_invalid_transport_raises():
    with pytest.raises(ValueError):
        record_cost("session-1", transport="bogus")


def test_cost_request_rejects_negative_duration():
    with pytest.raises(ValidationError):
        CostRecordRequest(audio_duration_seconds=-1)


def test_cost_request_rejects_duration_over_max():
    with pytest.raises(ValidationError):
        CostRecordRequest(audio_duration_seconds=7200)


def test_cost_request_rejects_negative_tokens():
    with pytest.raises(ValidationError):
        CostRecordRequest(tokens_in=-1)


def test_cost_request_rejects_invalid_transport():
    with pytest.raises(ValidationError):
        CostRecordRequest(transport="bogus")


if __name__ == "__main__":
    test_calculate_estimate()
    test_record_cost_realtime()
    test_record_cost_gateway()
    test_record_cost_clamps_duration_to_max()
    test_record_cost_clamps_negative_values()
    test_record_cost_invalid_transport_raises()
    test_cost_request_rejects_negative_duration()
    test_cost_request_rejects_duration_over_max()
    test_cost_request_rejects_negative_tokens()
    test_cost_request_rejects_invalid_transport()
    print("All cost tests passed.")
