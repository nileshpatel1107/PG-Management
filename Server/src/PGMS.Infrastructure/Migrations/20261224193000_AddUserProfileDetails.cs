using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using PGMS.Infrastructure.Data;

#nullable disable

namespace PGMS.Infrastructure.Migrations
{
    [DbContext(typeof(ApplicationDbContext))]
    [Migration("20261224193000_AddUserProfileDetails")]
    public partial class AddUserProfileDetails : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>("address", "users", "character varying(1000)", nullable: true, maxLength: 1000);
            migrationBuilder.AddColumn<string>("full_name", "users", "character varying(200)", nullable: true, maxLength: 200);
            migrationBuilder.AddColumn<string>("phone", "users", "character varying(30)", nullable: true, maxLength: 30);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn("address", "users");
            migrationBuilder.DropColumn("full_name", "users");
            migrationBuilder.DropColumn("phone", "users");
        }
    }
}
