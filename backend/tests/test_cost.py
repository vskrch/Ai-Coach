"""Cost calculation tests (VOICE-005)."""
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
    assert row["audio_duration_seconds"] is None or row["audio_duration_seconds"] == 0


if __name__ == "__main__":
    test_calculate_estimate()
    test_record_cost_realtime()
    test_record_cost_gateway()
    print("All cost tests passed.")
