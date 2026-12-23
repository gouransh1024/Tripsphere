-- ============================================================================
-- TripSphere Migration 002: Performance Indexes & Concurrency Helpers
-- ============================================================================

-- Property Search & Filtering
CREATE INDEX idx_properties_destination ON properties (LOWER(destination));
CREATE INDEX idx_properties_city_country ON properties (LOWER(city), LOWER(country));
CREATE INDEX idx_properties_published_score ON properties (is_published, review_score DESC);
CREATE INDEX idx_properties_manager ON properties (manager_id);

-- Room Types & Inventory Hot Paths
CREATE INDEX idx_room_types_property ON room_types (property_id);
CREATE INDEX idx_room_inventory_lookup
    ON room_inventory (room_type_id, inventory_date)
    INCLUDE (available_units, held_units, reserved_units, is_closed);

-- Hold Expiry Sweeper Hot Path
CREATE INDEX idx_inventory_holds_active_expiry
    ON inventory_holds (expires_at)
    WHERE status = 'ACTIVE';
CREATE INDEX idx_inventory_holds_user ON inventory_holds (user_id, status);

-- Reservations & Traveler Itineraries
CREATE INDEX idx_reservations_user_created ON reservations (user_id, created_at DESC);
CREATE INDEX idx_reservations_property_dates ON reservations (property_id, check_in, check_out);
CREATE INDEX idx_reservations_status ON reservations (status);

-- Payments & Refunds
CREATE INDEX idx_payments_reservation ON payments (reservation_id);
CREATE INDEX idx_refunds_reservation ON refunds (reservation_id);

-- Notifications Worker Queue
CREATE INDEX idx_notifications_queued
    ON notifications (status, created_at)
    WHERE status IN ('QUEUED', 'FAILED');

-- Audit Log Queries
CREATE INDEX idx_audit_entity ON audit_logs (entity_type, entity_id, created_at DESC);

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_properties_updated_at BEFORE UPDATE ON properties FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_room_types_updated_at BEFORE UPDATE ON room_types FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_room_inventory_updated_at BEFORE UPDATE ON room_inventory FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_holds_updated_at BEFORE UPDATE ON inventory_holds FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON reservations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_refunds_updated_at BEFORE UPDATE ON refunds FOR EACH ROW EXECUTE FUNCTION set_updated_at();
