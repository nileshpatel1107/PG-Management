using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using PGMS.Api.Middleware;
using PGMS.Application;
using PGMS.Infrastructure;
using PGMS.Infrastructure.Data;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;
if (builder.Environment.IsDevelopment())
{
    // Keep workstation overrides out of published artifacts. Environment variables win.
    config.AddJsonFile("appsettings.Local.json", optional: true).AddEnvironmentVariables();
}
if (string.IsNullOrWhiteSpace(config.GetConnectionString("DefaultConnection")))
    throw new InvalidOperationException("Set ConnectionStrings__DefaultConnection.");
if (string.IsNullOrWhiteSpace(config["Jwt:Secret"]) || config["Jwt:Secret"]!.Length < 32)
    throw new InvalidOperationException("Set Jwt__Secret to a random secret of at least 32 characters.");

if (int.TryParse(config["PORT"], out var port))
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.AddControllers().AddJsonOptions(options =>
    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddInfrastructure(config);
builder.Services.AddApplication();
builder.Services.AddScoped<PGMS.Infrastructure.Services.NotificationService>();
builder.Services.AddHttpClient("Resend", c => c.Timeout = TimeSpan.FromSeconds(12));
builder.Services.AddHostedService<PGMS.Api.NotificationWorker>();

var origins = config.GetSection("Cors:Origins").Get<string[]>() ??
    (builder.Environment.IsDevelopment() ? ["http://localhost:5173", "http://localhost:3000"] : Array.Empty<string>());
if (origins.Any(o => !Uri.TryCreate(o, UriKind.Absolute, out var uri) ||
    uri.GetLeftPart(UriPartial.Authority) != o || o.Contains('*') ||
    (uri.Scheme != "https" && !(uri.Scheme == "http" && uri.IsLoopback))))
    throw new InvalidOperationException("Use explicit HTTPS origins or local development origins.");
builder.Services.AddCors(options =>
{
    if (origins.Length > 0)
        options.AddDefaultPolicy(policy => policy.WithOrigins(origins).AllowAnyMethod().AllowAnyHeader().AllowCredentials());
});

var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Render terminates HTTPS. Serve the compiled client and API on the same origin.
app.UseMiddleware<ExceptionHandlingMiddleware>();
app.UseStaticFiles();
app.UseRouting();
if (origins.Length > 0) app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapGet("/healthz", () => Results.Ok(new { status = "ready" }));
app.MapFallback("/api/{**path}", () => Results.NotFound());
app.MapFallbackToFile("index.html");

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    await db.Database.MigrateAsync();
    await SeedData.SeedRolesAsync(db);
    await SeedData.EnsureAdministratorAsync(db, config["Bootstrap:Email"], config["Bootstrap:Password"]);
    if (app.Environment.IsDevelopment() && config.GetValue<bool>("Seed:Demo"))
        await SeedData.SeedPGAndRoomsAsync(db);
}
app.Run();
