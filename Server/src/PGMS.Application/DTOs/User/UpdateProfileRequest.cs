namespace PGMS.Application.DTOs.User;

public class UpdateProfileRequest
{
    public string Email { get; set; } = string.Empty;
    public string? FullName { get; set; }
    public string? Phone { get; set; }
    public string? Address { get; set; }
}
