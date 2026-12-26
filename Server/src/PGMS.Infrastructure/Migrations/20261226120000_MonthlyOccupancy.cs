using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using PGMS.Infrastructure.Data;

namespace PGMS.Infrastructure.Migrations;

// Keep only the last state per entity per India calendar month. Carry unchanged
// rows forward at read time, even when the API was offline at month end.
[DbContext(typeof(ApplicationDbContext))]
[Migration("20261226120000_MonthlyOccupancy")]
public class MonthlyOccupancy : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE TABLE occupancy_history (
            kind text NOT NULL, entity uuid NOT NULL, period date NOT NULL,
            pg uuid NOT NULL, removed boolean NOT NULL, room text, capacity integer,
            occupied integer, link uuid, joined timestamptz, exited timestamptz,
            PRIMARY KEY(kind, entity, period)
        );
        CREATE INDEX occupancy_scope ON occupancy_history(pg, period);
        CREATE TABLE occupancy_start AS
            SELECT date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date AS period;

        CREATE VIEW occupancy_source AS
            SELECT 'pgs'::text kind, id entity, id pg, is_deleted removed,
                   NULL::text room, NULL::integer capacity, NULL::integer occupied,
                   NULL::uuid link, NULL::timestamptz joined, NULL::timestamptz exited FROM pgs
            UNION ALL
            SELECT 'rooms', id, pg_id, is_deleted, upper(trim(room_number)), capacity, occupied_beds,
                   NULL, NULL, NULL FROM rooms
            UNION ALL
            SELECT 'tenants', id, pg_id, is_deleted, upper(trim(room_number)), NULL, NULL,
                   bed_id, join_date, exit_date FROM tenants
            UNION ALL
            SELECT 'beds', b.id, r.pg_id, b.is_deleted, NULL, NULL, b.is_occupied::int,
                   b.room_id, NULL, NULL FROM beds b JOIN rooms r ON r.id = b.room_id;

        CREATE FUNCTION track_occupancy() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            INSERT INTO occupancy_history
            SELECT kind, entity, date_trunc('month', statement_timestamp() AT TIME ZONE 'Asia/Kolkata')::date,
                   pg, removed, room, capacity, occupied, link, joined, exited
            FROM occupancy_source WHERE kind = TG_TABLE_NAME AND entity = NEW.id
            ON CONFLICT (kind, entity, period) DO UPDATE SET
                pg = excluded.pg, removed = excluded.removed, room = excluded.room,
                capacity = excluded.capacity, occupied = excluded.occupied,
                link = excluded.link, joined = excluded.joined, exited = excluded.exited;
            RETURN NEW;
        END $$;
        CREATE TRIGGER pg_occupancy AFTER INSERT OR UPDATE OF is_deleted ON pgs
            FOR EACH ROW EXECUTE FUNCTION track_occupancy();
        CREATE TRIGGER room_occupancy AFTER INSERT OR UPDATE OF is_deleted, room_number, capacity, occupied_beds, pg_id ON rooms
            FOR EACH ROW EXECUTE FUNCTION track_occupancy();
        CREATE TRIGGER tenant_occupancy AFTER INSERT OR UPDATE OF is_deleted, room_number, bed_id, join_date, exit_date, pg_id ON tenants
            FOR EACH ROW EXECUTE FUNCTION track_occupancy();
        CREATE TRIGGER bed_occupancy AFTER INSERT OR UPDATE OF is_deleted, room_id, is_occupied ON beds
            FOR EACH ROW EXECUTE FUNCTION track_occupancy();

        INSERT INTO occupancy_history
            SELECT kind, entity, period, pg, removed, room, capacity, occupied, link, joined, exited
            FROM occupancy_source CROSS JOIN occupancy_start;
        """);

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        DROP TRIGGER bed_occupancy ON beds;
        DROP TRIGGER tenant_occupancy ON tenants;
        DROP TRIGGER room_occupancy ON rooms;
        DROP TRIGGER pg_occupancy ON pgs;
        DROP FUNCTION track_occupancy();
        DROP VIEW occupancy_source;
        DROP TABLE occupancy_history, occupancy_start;
        """);
}
