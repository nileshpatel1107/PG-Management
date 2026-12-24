using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PGMS.Domain.Entities;

namespace PGMS.Infrastructure.Data.Configurations;

public class TenantConfiguration : IEntityTypeConfiguration<Tenant>
{
    public void Configure(EntityTypeBuilder<Tenant> builder)
    {
        builder.ToTable("tenants");

        builder.HasKey(t => t.Id);
        builder.Property(t => t.Id).HasColumnName("id");

        builder.Property(t => t.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.HasIndex(t => t.UserId).IsUnique();

        builder.Property(t => t.PGId)
            .HasColumnName("pg_id")
            .IsRequired();

        builder.HasIndex(t => t.PGId);

        builder.Property(t => t.BedId)
            .HasColumnName("bed_id");

        builder.HasIndex(t => t.BedId);

        builder.Property(t => t.JoinDate)
            .HasColumnName("join_date")
            .IsRequired();

        builder.Property(t => t.ExitDate)
            .HasColumnName("exit_date");

        builder.Property(t => t.FullName).HasColumnName("full_name").HasMaxLength(200);
        builder.Property(t => t.Phone).HasColumnName("phone").HasMaxLength(30);
        builder.Property(t => t.DateOfBirth).HasColumnName("date_of_birth");
        builder.Property(t => t.Address).HasColumnName("address").HasMaxLength(1000);
        builder.Property(t => t.MonthlyRent).HasColumnName("monthly_rent").HasColumnType("decimal(10,2)");
        builder.Property(t => t.RoomNumber).HasColumnName("room_number").HasMaxLength(50);
        builder.Property(t => t.BedNumber).HasColumnName("bed_number").HasMaxLength(50);
        builder.Property(t => t.DocumentType).HasColumnName("document_type").HasMaxLength(100);
        builder.Property(t => t.DocumentNumber).HasColumnName("document_number").HasMaxLength(100);
        builder.Property(t => t.DocumentUrl).HasColumnName("document_url").HasMaxLength(2000);
        builder.Property(t => t.GuardianName).HasColumnName("guardian_name").HasMaxLength(200);
        builder.Property(t => t.GuardianPhone).HasColumnName("guardian_phone").HasMaxLength(30);
        builder.Property(t => t.GuardianRelation).HasColumnName("guardian_relation").HasMaxLength(100);
        builder.Property(t => t.EmergencyContactName).HasColumnName("emergency_contact_name").HasMaxLength(200);
        builder.Property(t => t.EmergencyContactPhone).HasColumnName("emergency_contact_phone").HasMaxLength(30);
        builder.Property(t => t.EmergencyContactRelation).HasColumnName("emergency_contact_relation").HasMaxLength(100);
        builder.Property(t => t.FamilyDetails).HasColumnName("family_details").HasMaxLength(2000);

        builder.Property(t => t.CreatedAt)
            .HasColumnName("created_at")
            .IsRequired();

        builder.Property(t => t.UpdatedAt)
            .HasColumnName("updated_at");

        builder.Property(t => t.IsDeleted)
            .HasColumnName("is_deleted")
            .IsRequired();

        builder.HasOne(t => t.User)
            .WithOne(u => u.Tenant)
            .HasForeignKey<Tenant>(t => t.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(t => t.PG)
            .WithMany(p => p.Tenants)
            .HasForeignKey(t => t.PGId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(t => t.Bed)
            .WithOne(b => b.Tenant)
            .HasForeignKey<Tenant>(t => t.BedId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}

