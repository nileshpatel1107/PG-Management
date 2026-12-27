using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PGMS.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class StudentSettlements : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "DepositHeld",
                table: "tenants",
                type: "numeric",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<bool>(
                name: "Settled",
                table: "tenants",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "deposit_entries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    PGId = table.Column<Guid>(type: "uuid", nullable: false),
                    RecordedBy = table.Column<Guid>(type: "uuid", nullable: false),
                    RecordedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Kind = table.Column<string>(type: "text", nullable: false),
                    Method = table.Column<string>(type: "text", nullable: false),
                    Reference = table.Column<string>(type: "text", nullable: true),
                    Note = table.Column<string>(type: "text", nullable: false),
                    Room = table.Column<string>(type: "text", nullable: true),
                    Bed = table.Column<string>(type: "text", nullable: true),
                    HeldBefore = table.Column<decimal>(type: "numeric", nullable: false),
                    Received = table.Column<decimal>(type: "numeric", nullable: false),
                    Refunded = table.Column<decimal>(type: "numeric", nullable: false),
                    RentDue = table.Column<decimal>(type: "numeric", nullable: false),
                    Charges = table.Column<decimal>(type: "numeric", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_deposit_entries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_deposit_entries_tenants_TenantId",
                        column: x => x.TenantId,
                        principalTable: "tenants",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_deposit_entries_PGId_Reference",
                table: "deposit_entries",
                columns: new[] { "PGId", "Reference" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_deposit_entries_TenantId",
                table: "deposit_entries",
                column: "TenantId",
                unique: true,
                filter: "\"Kind\" = 'Checkout'");

            migrationBuilder.CreateIndex(
                name: "IX_deposit_entries_TenantId_RecordedAt",
                table: "deposit_entries",
                columns: new[] { "TenantId", "RecordedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "deposit_entries");

            migrationBuilder.DropColumn(
                name: "DepositHeld",
                table: "tenants");

            migrationBuilder.DropColumn(
                name: "Settled",
                table: "tenants");
        }
    }
}
