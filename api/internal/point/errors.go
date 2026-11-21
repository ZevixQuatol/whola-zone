package point

import "errors"

var (
	ErrNotFound  = errors.New("point not found")
	ErrConflict  = errors.New("point conflict")
	ErrForbidden = errors.New("point forbidden")
	ErrInvalid   = errors.New("point invalid")
	ErrLimit     = errors.New("point creation limit reached")
)

type ValidationError struct{ Message string }

func (e ValidationError) Error() string { return e.Message }

func invalid(message string) error { return ValidationError{Message: message} }
