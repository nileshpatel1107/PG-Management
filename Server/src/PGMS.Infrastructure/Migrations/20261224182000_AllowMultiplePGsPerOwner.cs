using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using PGMS.Infrastructure.Data;

#nullable disable

namespace PGMS.Infrastructure.Migrations
{
    [DbContext(typeof(ApplicationDbContext))]
    [Migration("20261224182000_AllowMultiplePGsPerOwner")]
    public partial class AllowMultiplePGsPerOwner : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_pgs_owner_id",
                table: "pgs");

            migrationBuilder.CreateIndex(
                name: "IX_pgs_owner_id",
                table: "pgs",
                column: "owner_id");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_pgs_owner_id",
                table: "pgs");

            migrationBuilder.CreateIndex(
                name: "IX_pgs_owner_id",
                table: "pgs",
                column: "owner_id",
                unique: true);
        }
    }
}
