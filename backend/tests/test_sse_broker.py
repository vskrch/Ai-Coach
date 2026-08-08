"""SSE broker tests — in-memory, no external deps."""
import asyncio

from app.sse_broker import SSEEventBroker


async def test_publish_subscribe():
    broker = SSEEventBroker()
    session_id = "test-session"

    queue, missed = await broker.subscribe(session_id, since=0)
    assert missed == []

    seq = await broker.publish(session_id, {"type": "state_change", "to_state": "intro"})
    assert seq == 1

    event = await asyncio.wait_for(queue.get(), timeout=1)
    assert event["type"] == "state_change"
    assert event["seq"] == 1

    await broker.unsubscribe(session_id, queue)


async def test_replay_missed_events():
    broker = SSEEventBroker()
    session_id = "test-session-2"

    await broker.publish(session_id, {"type": "a"})
    await broker.publish(session_id, {"type": "b"})

    queue, missed = await broker.subscribe(session_id, since=0)
    assert len(missed) == 2
    assert missed[0]["type"] == "a"
    assert missed[1]["type"] == "b"

    await broker.unsubscribe(session_id, queue)


async def test_subscribe_with_since():
    broker = SSEEventBroker()
    session_id = "test-session-3"

    await broker.publish(session_id, {"type": "a"})
    seq2 = await broker.publish(session_id, {"type": "b"})

    queue, missed = await broker.subscribe(session_id, since=seq2 - 1)
    assert len(missed) == 1
    assert missed[0]["type"] == "b"

    await broker.unsubscribe(session_id, queue)


async def test_buffer_cap():
    broker = SSEEventBroker()
    broker.BUFFER_SIZE = 5
    session_id = "test-session-4"

    for i in range(10):
        await broker.publish(session_id, {"type": "event", "i": i})

    queue, missed = await broker.subscribe(session_id, since=0)
    assert len(missed) == 5
    assert missed[0]["i"] == 5

    await broker.unsubscribe(session_id, queue)


if __name__ == "__main__":
    asyncio.run(test_publish_subscribe())
    asyncio.run(test_replay_missed_events())
    asyncio.run(test_subscribe_with_since())
    asyncio.run(test_buffer_cap())
    print("All SSE broker tests passed.")
