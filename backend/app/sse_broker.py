import asyncio
from collections import deque
from dataclasses import dataclass


@dataclass
class _RingEntry:
    seq: int
    event: dict


class SSEEventBroker:
    """In-memory ring buffer for SSE event replay on reconnect (STATE-004).

    ponytail: per-session in-memory ring buffer, capped at 100 events (~5 min window).
    Upgrade to Redis pub/sub if multi-process or horizontal scaling needed.
    """

    BUFFER_SIZE = 100

    def __init__(self) -> None:
        self._seq: dict[str, int] = {}
        self._buffers: dict[str, deque[_RingEntry]] = {}
        self._subscribers: dict[str, list[asyncio.Queue]] = {}
        self._lock = asyncio.Lock()

    async def publish(self, session_id: str, event: dict) -> int:
        async with self._lock:
            seq = self._seq.get(session_id, 0) + 1
            self._seq[session_id] = seq
            entry = _RingEntry(seq=seq, event={**event, "seq": seq})

            buf = self._buffers.setdefault(session_id, deque(maxlen=self.BUFFER_SIZE))
            buf.append(entry)

            for queue in self._subscribers.get(session_id, []):
                await queue.put(entry.event)

            return seq

    async def subscribe(self, session_id: str, since: int = 0) -> tuple[asyncio.Queue, list[dict]]:
        async with self._lock:
            queue: asyncio.Queue = asyncio.Queue()
            self._subscribers.setdefault(session_id, []).append(queue)

            missed = []
            buf = self._buffers.get(session_id, deque())
            for entry in buf:
                if entry.seq > since:
                    missed.append(entry.event)

            return queue, missed

    async def unsubscribe(self, session_id: str, queue: asyncio.Queue) -> None:
        async with self._lock:
            subs = self._subscribers.get(session_id, [])
            if queue in subs:
                subs.remove(queue)

    async def cleanup_session(self, session_id: str) -> None:
        """Evict ring buffer and sequence counter for a completed session."""
        async with self._lock:
            self._buffers.pop(session_id, None)
            self._seq.pop(session_id, None)
            self._subscribers.pop(session_id, None)


broker = SSEEventBroker()
