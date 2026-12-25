using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace PGMS.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddRentLedger : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "rent_payments",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    request_id = table.Column<Guid>(type: "uuid", nullable: false),
                    pg_id = table.Column<Guid>(type: "uuid", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false),
                    collected_by = table.Column<Guid>(type: "uuid", nullable: false),
                    month = table.Column<DateOnly>(type: "date", nullable: false),
                    paid_on = table.Column<DateOnly>(type: "date", nullable: false),
                    recorded_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    amount = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    rent = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    balance_after = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    method = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    reference = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: true),
                    student = table.Column<string>(type: "text", nullable: false),
                    property = table.Column<string>(type: "text", nullable: false),
                    address = table.Column<string>(type: "text", nullable: false),
                    room = table.Column<string>(type: "text", nullable: true),
                    bed = table.Column<string>(type: "text", nullable: true),
                    collector = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_rent_payments", x => x.id);
                    table.CheckConstraint("ck_payment_amounts", "amount > 0 AND balance_after >= 0 AND balance_after + amount <= rent");
                    table.ForeignKey(
                        name: "FK_rent_payments_pgs_pg_id",
                        column: x => x.pg_id,
                        principalTable: "pgs",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_rent_payments_tenants_tenant_id",
                        column: x => x.tenant_id,
                        principalTable: "tenants",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_rent_payments_users_collected_by",
                        column: x => x.collected_by,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "rent_rates",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false),
                    from_month = table.Column<DateOnly>(type: "date", nullable: false),
                    amount = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_rent_rates", x => x.id);
                    table.ForeignKey(
                        name: "FK_rent_rates_tenants_tenant_id",
                        column: x => x.tenant_id,
                        principalTable: "tenants",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_rent_payments_collected_by",
                table: "rent_payments",
                column: "collected_by");

            migrationBuilder.CreateIndex(
                name: "IX_rent_payments_pg_id_reference",
                table: "rent_payments",
                columns: new[] { "pg_id", "reference" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_rent_payments_request_id",
                table: "rent_payments",
                column: "request_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_rent_payments_tenant_id_month",
                table: "rent_payments",
                columns: new[] { "tenant_id", "month" });

            migrationBuilder.CreateIndex(
                name: "IX_rent_rates_tenant_id_from_month",
                table: "rent_rates",
                columns: new[] { "tenant_id", "from_month" });

            // Start from rollout. Never infer unpaid months before this ledger existed.
            migrationBuilder.Sql("""
                INSERT INTO rent_rates (tenant_id, from_month, amount)
                SELECT id, date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date, monthly_rent
                FROM tenants WHERE NOT is_deleted;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "rent_payments");

            migrationBuilder.DropTable(
                name: "rent_rates");
        }
    }
}
