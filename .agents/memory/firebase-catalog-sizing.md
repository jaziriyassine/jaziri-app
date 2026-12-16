---
name: Firebase catalog sizing
description: The IPTV Firebase catalog contains sparse arrays and very large detail payloads.
---

Treat IPTV catalog endpoints as potentially sparse and large. Read bounded pages for movies and series, ignore null placeholders, and load channel categories incrementally rather than rendering the entire catalog at once.

**Why:** The current Firebase data includes a multi-hundred-megabyte series detail payload and thousands of sparse entries; an unbounded request blocks the Expo client and makes all catalog sections appear unavailable.

**How to apply:** Keep initial catalog requests bounded, derive pagination from the Firebase key/index cursor, and load full item details only when the user opens an item.