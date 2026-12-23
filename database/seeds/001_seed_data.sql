-- ============================================================================
-- TripSphere Seed Data 001: Synthetic Boutique Hospitality Catalog
-- NOTE: Passwords below are placeholders. Run services/api seed script for
-- real scrypt hashes. Never use synthetic credentials in production.
-- ============================================================================

INSERT INTO cancellation_policies (code, name, description, free_cancel_hours_before, late_fee_percent, no_show_fee_percent)
VALUES
    ('FLEX_48', 'Flexible 48h', 'Free cancellation up to 48 hours before check-in. 25% fee thereafter.', 48, 25.00, 100.00),
    ('MOD_72', 'Moderate 72h', 'Free cancellation up to 72 hours before check-in. 50% fee thereafter.', 72, 50.00, 100.00),
    ('STRICT_NONREF', 'Non-Refundable Saver', 'Discounted rate. 100% fee on cancellation after booking.', 0, 100.00, 100.00)
ON CONFLICT (code) DO NOTHING;

-- Sample PostgreSQL inventory generator for the next 120 days (execute after seeding room_types)
-- INSERT INTO room_inventory (room_type_id, inventory_date, total_units, available_units, held_units, reserved_units)
-- SELECT rt.id, d::date, rt.total_units, rt.total_units, 0, 0
-- FROM room_types rt
-- CROSS JOIN generate_series(CURRENT_DATE, CURRENT_DATE + INTERVAL '120 days', INTERVAL '1 day') AS d
-- ON CONFLICT (room_type_id, inventory_date) DO NOTHING;
