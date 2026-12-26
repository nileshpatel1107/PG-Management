using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using PGMS.Api.Middleware;
using PGMS.Application;
using PGMS.Infrastructure;
using PGMS.Infrastructure.Data;

var builder = WebApplication.CreateBuilder(args);

// ================================
// SERVICES
// ================================

// Controllers + JSON config
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    });

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// Infrastructure (Database, JWT, Repositories)
builder.Services.AddInfrastructure(builder.Configuration);

// Application Layer
builder.Services.AddApplication();
builder.Services.AddScoped<PGMS.Infrastructure.Services.NotificationService>();
builder.Services.AddHttpClient("Resend", c => c.Timeout = TimeSpan.FromSeconds(12));
builder.Services.AddHostedService<PGMS.Api.NotificationWorker>();

// ================================
// CORS
// ================================

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.WithOrigins(
                "http://localhost:5173",
                "http://localhost:3000",
                "https://orange-beach-0ab4f6f0f.2.azurestaticapps.net",
                "https://pg-management.azurewebsites.net" // 👈 your frontend Azure URL (change if different)
            )
            .AllowAnyMethod()
            .AllowAnyHeader()
            .AllowCredentials();
    });
});

var app = builder.Build();

// ================================
// MIDDLEWARE PIPELINE
// ================================

// ✅ Enable Swagger in ALL environments (for now)
app.UseSwagger();
app.UseSwaggerUI();

// Redirect HTTP → HTTPS
app.UseHttpsRedirection();

app.UseCors("AllowAll");

// Global Exception Handler
app.UseMiddleware<ExceptionHandlingMiddleware>();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// ================================
// DATABASE MIGRATION ON STARTUP
// ================================

using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;

    try
    {
        var context = services.GetRequiredService<ApplicationDbContext>();
        var logger = services.GetRequiredService<ILogger<Program>>();

        logger.LogInformation("Applying database migrations...");
        await context.Database.MigrateAsync();
        logger.LogInformation("Database migrations applied successfully.");

        await SeedData.SeedRolesAsync(context);
        await SeedData.SeedPGAndRoomsAsync(context);
        logger.LogInformation("Database seeding completed.");
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "An error occurred while migrating the database.");
        throw;
    }
}

app.Run();
