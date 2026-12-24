using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using PGMS.Infrastructure.Data;

#nullable disable

namespace PGMS.Infrastructure.Migrations
{
    [DbContext(typeof(ApplicationDbContext))]
    [Migration("20261224191500_AddTenantOnboardingDetails")]
    public partial class AddTenantOnboardingDetails : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>("address", "tenants", "character varying(1000)", nullable: true, maxLength: 1000);
            migrationBuilder.AddColumn<string>("bed_number", "tenants", "character varying(50)", nullable: true, maxLength: 50);
            migrationBuilder.AddColumn<DateTime>("date_of_birth", "tenants", "timestamp with time zone", nullable: true);
            migrationBuilder.AddColumn<string>("document_number", "tenants", "character varying(100)", nullable: true, maxLength: 100);
            migrationBuilder.AddColumn<string>("document_type", "tenants", "character varying(100)", nullable: true, maxLength: 100);
            migrationBuilder.AddColumn<string>("document_url", "tenants", "character varying(2000)", nullable: true, maxLength: 2000);
            migrationBuilder.AddColumn<string>("emergency_contact_name", "tenants", "character varying(200)", nullable: true, maxLength: 200);
            migrationBuilder.AddColumn<string>("emergency_contact_phone", "tenants", "character varying(30)", nullable: true, maxLength: 30);
            migrationBuilder.AddColumn<string>("emergency_contact_relation", "tenants", "character varying(100)", nullable: true, maxLength: 100);
            migrationBuilder.AddColumn<string>("family_details", "tenants", "character varying(2000)", nullable: true, maxLength: 2000);
            migrationBuilder.AddColumn<string>("full_name", "tenants", "character varying(200)", nullable: true, maxLength: 200);
            migrationBuilder.AddColumn<string>("guardian_name", "tenants", "character varying(200)", nullable: true, maxLength: 200);
            migrationBuilder.AddColumn<string>("guardian_phone", "tenants", "character varying(30)", nullable: true, maxLength: 30);
            migrationBuilder.AddColumn<string>("guardian_relation", "tenants", "character varying(100)", nullable: true, maxLength: 100);
            migrationBuilder.AddColumn<decimal>("monthly_rent", "tenants", "decimal(10,2)", nullable: true);
            migrationBuilder.AddColumn<string>("phone", "tenants", "character varying(30)", nullable: true, maxLength: 30);
            migrationBuilder.AddColumn<string>("room_number", "tenants", "character varying(50)", nullable: true, maxLength: 50);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var column in new[]
            {
                "address", "bed_number", "date_of_birth", "document_number", "document_type", "document_url",
                "emergency_contact_name", "emergency_contact_phone", "emergency_contact_relation",
                "family_details", "full_name", "guardian_name", "guardian_phone", "guardian_relation",
                "monthly_rent", "phone", "room_number"
            })
            {
                migrationBuilder.DropColumn(column, "tenants");
            }
        }
    }
}
