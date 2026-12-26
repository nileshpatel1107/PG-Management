using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PGMS.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class RentTransfers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "TransferId",
                table: "notifications",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "rent_destinations",
                columns: table => new
                {
                    PGId = table.Column<Guid>(type: "uuid", nullable: false),
                    Holder = table.Column<string>(type: "text", nullable: true),
                    Bank = table.Column<string>(type: "text", nullable: true),
                    Account = table.Column<string>(type: "text", nullable: true),
                    Ifsc = table.Column<string>(type: "text", nullable: true),
                    Qr = table.Column<byte[]>(type: "bytea", nullable: true),
                    Revision = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_rent_destinations", x => x.PGId);
                    table.ForeignKey(
                        name: "FK_rent_destinations_pgs_PGId",
                        column: x => x.PGId,
                        principalTable: "pgs",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "rent_transfers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PGId = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubmittedBy = table.Column<Guid>(type: "uuid", nullable: false),
                    Student = table.Column<string>(type: "text", nullable: false),
                    SubmittedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Month = table.Column<DateOnly>(type: "date", nullable: false),
                    PaidOn = table.Column<DateOnly>(type: "date", nullable: false),
                    Amount = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    Method = table.Column<string>(type: "text", nullable: false),
                    Reference = table.Column<string>(type: "text", nullable: false),
                    Proof = table.Column<byte[]>(type: "bytea", nullable: false),
                    DestinationRevision = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    Reason = table.Column<string>(type: "text", nullable: true),
                    ReviewedBy = table.Column<Guid>(type: "uuid", nullable: true),
                    ReviewedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ReceiptId = table.Column<long>(type: "bigint", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_rent_transfers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_rent_transfers_rent_payments_ReceiptId",
                        column: x => x.ReceiptId,
                        principalTable: "rent_payments",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_rent_transfers_tenants_TenantId",
                        column: x => x.TenantId,
                        principalTable: "tenants",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_rent_transfers_PGId_Reference",
                table: "rent_transfers",
                columns: new[] { "PGId", "Reference" },
                unique: true,
                filter: "\"Status\" <> 'Rejected'");

            migrationBuilder.CreateIndex(
                name: "IX_rent_transfers_PGId_Status_SubmittedAt",
                table: "rent_transfers",
                columns: new[] { "PGId", "Status", "SubmittedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_rent_transfers_ReceiptId",
                table: "rent_transfers",
                column: "ReceiptId");

            migrationBuilder.CreateIndex(
                name: "IX_rent_transfers_TenantId_Month",
                table: "rent_transfers",
                columns: new[] { "TenantId", "Month" },
                unique: true,
                filter: "\"Status\" = 'Pending'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "rent_destinations");

            migrationBuilder.DropTable(
                name: "rent_transfers");

            migrationBuilder.DropColumn(
                name: "TransferId",
                table: "notifications");
        }
    }
}
