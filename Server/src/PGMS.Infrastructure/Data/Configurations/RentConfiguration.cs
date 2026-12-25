using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PGMS.Domain.Entities;

namespace PGMS.Infrastructure.Data.Configurations;

public class RentConfiguration : IEntityTypeConfiguration<RentRate>, IEntityTypeConfiguration<RentPayment>
{
    public void Configure(EntityTypeBuilder<RentRate> b)
    {
        b.ToTable("rent_rates");
        b.Property(x => x.Id).HasColumnName("id");
        b.Property(x => x.TenantId).HasColumnName("tenant_id");
        b.Property(x => x.FromMonth).HasColumnName("from_month");
        b.Property(x => x.Amount).HasColumnName("amount").HasPrecision(10, 2);
        b.HasOne<Tenant>().WithMany().HasForeignKey(x => x.TenantId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(x => new { x.TenantId, x.FromMonth });
    }

    public void Configure(EntityTypeBuilder<RentPayment> b)
    {
        b.ToTable("rent_payments", t => t.HasCheckConstraint("ck_payment_amounts",
            "amount > 0 AND balance_after >= 0 AND balance_after + amount <= rent"));
        b.Property(x => x.Id).HasColumnName("id");
        b.Property(x => x.RequestId).HasColumnName("request_id");
        b.Property(x => x.PGId).HasColumnName("pg_id");
        b.Property(x => x.TenantId).HasColumnName("tenant_id");
        b.Property(x => x.CollectedBy).HasColumnName("collected_by");
        b.Property(x => x.Month).HasColumnName("month");
        b.Property(x => x.PaidOn).HasColumnName("paid_on");
        b.Property(x => x.RecordedAt).HasColumnName("recorded_at");
        b.Property(x => x.Amount).HasColumnName("amount").HasPrecision(10, 2);
        b.Property(x => x.Rent).HasColumnName("rent").HasPrecision(10, 2);
        b.Property(x => x.BalanceAfter).HasColumnName("balance_after").HasPrecision(10, 2);
        b.Property(x => x.Method).HasColumnName("method").HasMaxLength(20);
        b.Property(x => x.Reference).HasColumnName("reference").HasMaxLength(80);
        b.Property(x => x.Student).HasColumnName("student");
        b.Property(x => x.Property).HasColumnName("property");
        b.Property(x => x.Address).HasColumnName("address");
        b.Property(x => x.Room).HasColumnName("room");
        b.Property(x => x.Bed).HasColumnName("bed");
        b.Property(x => x.Collector).HasColumnName("collector");
        b.HasOne<Tenant>().WithMany().HasForeignKey(x => x.TenantId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<User>().WithMany().HasForeignKey(x => x.CollectedBy).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<PG>().WithMany().HasForeignKey(x => x.PGId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(x => x.RequestId).IsUnique();
        b.HasIndex(x => new { x.PGId, x.Reference }).IsUnique();
        b.HasIndex(x => new { x.TenantId, x.Month });
    }
}
