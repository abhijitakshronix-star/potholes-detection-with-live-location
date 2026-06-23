import queue
import threading

_lock = threading.Lock()
_queues: dict[str, queue.Queue] = {}


def register_survey(survey_id: str, maxsize: int = 60) -> None:
    with _lock:
        if survey_id not in _queues:
            _queues[survey_id] = queue.Queue(maxsize=maxsize)


def publish_frame(survey_id: str, jpeg_bytes: bytes) -> None:
    with _lock:
        q = _queues.get(survey_id)
    if q is None:
        return
    try:
        q.put_nowait(jpeg_bytes)
    except queue.Full:
        # Drop oldest frame to keep stream fresh rather than blocking the detector
        try:
            q.get_nowait()
        except queue.Empty:
            pass
        try:
            q.put_nowait(jpeg_bytes)
        except queue.Full:
            pass


def finish_survey(survey_id: str) -> None:
    with _lock:
        q = _queues.get(survey_id)
    if q is not None:
        q.put(None)  # sentinel — tells the WebSocket handler the stream is over


def get_next_frame(survey_id: str, timeout: float = 5.0) -> bytes | None:
    """Blocking get called from run_in_executor. Returns None on sentinel, b"" on timeout."""
    with _lock:
        q = _queues.get(survey_id)
    if q is None:
        return None
    try:
        return q.get(block=True, timeout=timeout)
    except queue.Empty:
        return b""


def cleanup_survey(survey_id: str) -> None:
    with _lock:
        _queues.pop(survey_id, None)
