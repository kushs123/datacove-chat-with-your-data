"""Domain errors. Mapped to HTTP responses by a handler in main.py."""


class DomainError(Exception):
    status_code = 400
    code = "domain_error"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotFoundError(DomainError):
    status_code = 404
    code = "not_found"


class ConflictError(DomainError):
    status_code = 409
    code = "conflict"


class LimitExceeded(DomainError):
    """A plan quota (rooms, sources, questions) has been hit — signal an upgrade."""

    status_code = 402
    code = "limit_exceeded"


class FeatureNotInPlan(DomainError):
    """A capability (connector category, SSO, roles, PII, VPC) isn't in the plan."""

    status_code = 402
    code = "feature_not_in_plan"
