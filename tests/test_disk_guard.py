"""Uploads are refused (507) when the data disk is nearly full (server.disk_has_room)."""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server  # noqa: E402


class DiskGuard(unittest.TestCase):
    def test_room_normally_and_refused_when_nearly_full(self):
        saved = (server.MIN_FREE, server.MIN_FREE_FRACTION)
        with tempfile.TemporaryDirectory() as d:
            try:
                server.MIN_FREE, server.MIN_FREE_FRACTION = 0, 0.0
                self.assertTrue(server.disk_has_room(d, 1024))
                server.MIN_FREE, server.MIN_FREE_FRACTION = 1 << 62, 1.0  # demands more than the disk has
                self.assertFalse(server.disk_has_room(d, 1024))
            finally:
                server.MIN_FREE, server.MIN_FREE_FRACTION = saved


if __name__ == "__main__":
    unittest.main()
