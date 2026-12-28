using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using PGMS.Domain.Entities;
using PGMS.Domain.Interfaces;

namespace PGMS.Infrastructure.Data;

public class ApplicationDbContext : DbContext
{
    private readonly bool emailEnabled;

    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options, IConfiguration config) : base(options)
    {
        emailEnabled = bool.TryParse(config["Notifications:EmailEnabled"], out var on) && on;
    }

    public DbSet<StaffMonth> StaffMonths => Set<StaffMonth>();
    public DbSet<MonthlyBudget> Budgets => Set<MonthlyBudget>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<ExpenseRule> ExpenseRules => Set<ExpenseRule>();
    public DbSet<RentDestination> RentDestinations => Set<RentDestination>();
    public DbSet<RentTransfer> RentTransfers => Set<RentTransfer>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<User> Users { get; set; }
    public DbSet<RefreshToken> RefreshTokens { get; set; }
    public DbSet<PG> PGs { get; set; }
    public DbSet<Room> Rooms { get; set; }
    public DbSet<Bed> Beds { get; set; }
    public DbSet<DepositEntry> DepositEntries => Set<DepositEntry>();
    public DbSet<Tenant> Tenants { get; set; }
    public DbSet<Complaint> Complaints { get; set; }
    public DbSet<RentPayment> RentPayments { get; set; }
    public DbSet<RentRate> RentRates { get; set; }
    public DbSet<RoleEntity> Roles { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Apply all entity configurations
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);

        modelBuilder.Entity<Tenant>().Property(t => t.DepositHeld).IsConcurrencyToken();
        modelBuilder.Entity<Tenant>().Property(t => t.Settled).IsConcurrencyToken();
        var deposits = modelBuilder.Entity<DepositEntry>();
        deposits.ToTable("deposit_entries");
        deposits.HasOne<Tenant>().WithMany().HasForeignKey(e => e.TenantId).OnDelete(DeleteBehavior.Restrict);
        deposits.HasIndex(e => new { e.TenantId, e.RecordedAt });
        deposits.HasIndex(e => new { e.PGId, e.Reference }).IsUnique();
        deposits.HasIndex(e => e.TenantId).IsUnique().HasFilter("\"Kind\" = 'Checkout'");

        var payroll = modelBuilder.Entity<StaffMonth>();
        payroll.ToTable("staff_months");
        payroll.HasIndex(m => new { m.PGId, m.StaffId, m.Month }).IsUnique();
        payroll.HasIndex(m => new { m.PGId, m.Reference }).IsUnique();
        payroll.Property(m => m.Revision).IsConcurrencyToken();
        payroll.HasOne<PG>().WithMany().HasForeignKey(m => m.PGId).OnDelete(DeleteBehavior.Restrict);
        payroll.HasOne<User>().WithMany().HasForeignKey(m => m.StaffId).OnDelete(DeleteBehavior.Restrict);
        payroll.HasOne<Expense>().WithOne().HasForeignKey<StaffMonth>(m => m.ExpenseId).OnDelete(DeleteBehavior.Restrict);
        payroll.HasMany(m => m.Days).WithOne().HasForeignKey(d => d.StaffMonthId);
        modelBuilder.Entity<AttendanceDay>().ToTable("staff_attendance").HasKey(d => new { d.StaffMonthId, d.Day });

        var budget = modelBuilder.Entity<MonthlyBudget>();
        budget.ToTable("monthly_budgets").HasQueryFilter(b => !b.IsDeleted);
        budget.HasOne<PG>().WithMany().HasForeignKey(b => b.PGId).OnDelete(DeleteBehavior.Restrict);
        budget.Property(b => b.Amount).HasPrecision(14, 2);
        budget.Property(b => b.Revision).IsConcurrencyToken();
        budget.HasIndex(b => new { b.PGId, b.Month, b.CategoryKey }).IsUnique().HasFilter("NOT \"IsDeleted\"");

        var expense = modelBuilder.Entity<Expense>();
        expense.ToTable("expenses").HasQueryFilter(e => !e.IsDeleted);
        expense.HasIndex(e => new { e.PGId, e.Due });
        expense.HasIndex(e => new { e.RuleId, e.Occurrence }).IsUnique();
        expense.Property(e => e.Amount).HasPrecision(12, 2);
        expense.Property(e => e.Revision).IsConcurrencyToken();
        expense.HasOne(e => e.PG).WithMany().HasForeignKey(e => e.PGId).OnDelete(DeleteBehavior.Restrict);
        expense.HasOne<ExpenseRule>().WithMany().HasForeignKey(e => e.RuleId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<ExpensePayment>().ToTable("expense_payments").Property(e => e.Amount).HasPrecision(12, 2);
        var rule = modelBuilder.Entity<ExpenseRule>();
        rule.ToTable("expense_rules").Property(e => e.Amount).HasPrecision(12, 2);
        rule.HasOne<PG>().WithMany().HasForeignKey(e => e.PGId).OnDelete(DeleteBehavior.Restrict);
        rule.Property(e => e.NextMonth).IsConcurrencyToken();

        var destinations = modelBuilder.Entity<RentDestination>();
        destinations.ToTable("rent_destinations").HasKey(x => x.PGId);
        destinations.Property(x => x.Revision).IsConcurrencyToken();
        destinations.HasOne<PG>().WithOne().HasForeignKey<RentDestination>(x => x.PGId).OnDelete(DeleteBehavior.Restrict);
        var transfers = modelBuilder.Entity<RentTransfer>();
        transfers.ToTable("rent_transfers");
        transfers.Property(x => x.Amount).HasPrecision(10, 2);
        transfers.Property(x => x.Status).IsConcurrencyToken();
        transfers.HasOne<Tenant>().WithMany().HasForeignKey(x => x.TenantId).OnDelete(DeleteBehavior.Restrict);
        transfers.HasOne<RentPayment>().WithMany().HasForeignKey(x => x.ReceiptId).OnDelete(DeleteBehavior.Restrict);
        transfers.HasIndex(x => new { x.PGId, x.Status, x.SubmittedAt });
        transfers.HasIndex(x => new { x.PGId, x.Reference }).IsUnique().HasFilter("\"Status\" <> 'Rejected'");
        transfers.HasIndex(x => new { x.TenantId, x.Month }).IsUnique().HasFilter("\"Status\" = 'Pending'");

        var notices = modelBuilder.Entity<Notification>();
        notices.ToTable("notifications");
        notices.HasIndex(n => n.ReminderKey).IsUnique();
        notices.HasIndex(n => new { n.UserId, n.CreatedAt });
        notices.HasIndex(n => n.RetryAt);

        // Global query filter for soft delete
        modelBuilder.Entity<User>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<RefreshToken>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<PG>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<Room>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<Bed>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<Tenant>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<Complaint>().HasQueryFilter(e => !e.IsDeleted);
        modelBuilder.Entity<RoleEntity>().HasQueryFilter(e => !e.IsDeleted);
    }

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        // Include each complaint event in the same commit as the underlying change.
        foreach (var entry in ChangeTracker.Entries<Complaint>().ToList())
        {
            var c = entry.Entity;
            var created = entry.State == EntityState.Added;
            var restored = entry.Property(x => x.IsDeleted).IsModified && !c.IsDeleted;
            if (c.IsDeleted || !(created || restored || entry.Property(x => x.Status).IsModified)) continue;

            var tenant = await Tenants.Include(t => t.PG).SingleOrDefaultAsync(t => t.Id == c.TenantId, cancellationToken);
            if (tenant == null) continue;
            var toOwner = created || restored;
            var status = c.Status == PGMS.Domain.Enums.ComplaintStatus.InProgress ? "in progress" : c.Status.ToString().ToLowerInvariant();
            Notifications.Add(new Notification
            {
                UserId = toOwner ? tenant.PG.OwnerId : tenant.UserId,
                TenantId = tenant.Id, PGId = tenant.PGId, ComplaintId = c.Id,
                Title = created ? "New complaint" : restored ? "Complaint reopened" : $"Complaint {status}",
                Message = c.Title
            });
        }

        // Record rate changes in the same transaction as onboarding or profile edits.
        foreach (var entry in ChangeTracker.Entries<Tenant>().ToList())
        {
            if (entry.State == EntityState.Added ||
                (entry.State == EntityState.Modified && entry.Property(t => t.MonthlyRent).IsModified))
            {
                var rent = entry.Entity.MonthlyRent;
                if (rent is < 0 or > 99999999.99m || (rent.HasValue && rent != decimal.Round(rent.Value, 2)))
                    throw new InvalidOperationException("Enter a valid monthly rent with at most two decimal places.");
                RentRates.Add(new RentRate
                {
                    TenantId = entry.Entity.Id,
                    FromMonth = RentRate.Month(RentRate.Today),
                    Amount = rent
                });
            }
        }

        // In-app-only events should never become mail when credentials are added later.
        if (!emailEnabled)
            foreach (var n in ChangeTracker.Entries<Notification>().Where(e => e.State == EntityState.Added))
                n.Entity.RetryAt = null;

        var entries = ChangeTracker.Entries<BaseEntity>();

        foreach (var entry in entries)
        {
            switch (entry.State)
            {
                case EntityState.Added:
                    entry.Entity.CreatedAt = DateTime.UtcNow;
                    break;
                case EntityState.Modified:
                    entry.Entity.UpdatedAt = DateTime.UtcNow;
                    break;
            }
        }

        return await base.SaveChangesAsync(cancellationToken);
    }
}

