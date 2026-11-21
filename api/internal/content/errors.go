package content

import "errors"

var (
	ErrNotFound     = errors.New("content not found")
	ErrConflict     = errors.New("content conflict")
	ErrForbidden    = errors.New("content forbidden")
	ErrPoint        = errors.New("content point invalid")
	ErrDomain       = errors.New("content domain invalid")
	ErrDomainMember = errors.New("domain membership required")
)

type ValidationError struct{ Message string }

func (e ValidationError) Error() string { return e.Message }
func invalid(message string) error      { return ValidationError{Message: message} }
