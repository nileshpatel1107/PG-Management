using FluentValidation;
using PGMS.Application.DTOs.PG;

namespace PGMS.Application.Validators;

public class UpdatePGRequestValidator : AbstractValidator<UpdatePGRequest>
{
    public UpdatePGRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Address).NotEmpty().MaximumLength(500);
    }
}
