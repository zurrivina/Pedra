import threading
import time

from app.database import get_db


def test_get_db_serializes_sessions():
    """Concurrent requests must not open overlapping DuckDB connections.

    NullPool opens a fresh connection per session and DuckDB rejects a second
    concurrent attach of the same file ("Unique file handle conflict") — the
    race fires when the frontend fires parallel fetches (Promise.all).
    """
    active = 0
    max_active = 0
    guard = threading.Lock()

    def worker():
        nonlocal active, max_active
        for _ in range(3):
            gen = get_db()
            next(gen)
            with guard:
                active += 1
                max_active = max(max_active, active)
            time.sleep(0.02)  # guarantee overlap between workers
            with guard:
                active -= 1
            gen.close()  # runs get_db's finally

    threads = [threading.Thread(target=worker) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert max_active == 1, f"{max_active} overlapping DB sessions"
