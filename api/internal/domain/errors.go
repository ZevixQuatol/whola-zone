package domain

import "errors"

var (
	ErrNotFound = errors.New("domain not found")
	ErrConflict = errors.New("domain conflict")
	ErrPoint    = errors.New("domain seed point invalid")
)

type ValidationError struct{ Message string }

func (e ValidationError) Error() string { return e.Message }

func invalid(message string) error { return ValidationError{Message: message} }
