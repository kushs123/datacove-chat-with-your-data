"""Data room — the isolation boundary.

A room owns its connected sources, its semantic layer, its access list, and its chat
history. Every read and query in the system carries a room_id; nothing crosses rooms.
"""
