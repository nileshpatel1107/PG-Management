using FluentValidation;
using PGMS.Application.DTOs.Room;

namespace PGMS.Application.Validators;

public class UpdateRoomRequestValidator : AbstractValidator<UpdateRoomRequest>
{
    public UpdateRoomRequestValidator()
    {
        RuleFor(x => x.RoomNumber)
            .MaximumLength(50)
            .When(x => x.RoomNumber != null);

        RuleFor(x => x.Capacity)
            .GreaterThan(0)
            .When(x => x.Capacity.HasValue);

        RuleFor(x => x.FloorNumber)
            .GreaterThanOrEqualTo(0)
            .When(x => x.FloorNumber.HasValue);

        RuleFor(x => x.Price)
            .GreaterThanOrEqualTo(0)
            .When(x => x.Price.HasValue);
    }
}
