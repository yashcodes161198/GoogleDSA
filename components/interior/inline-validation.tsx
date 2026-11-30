// Interior Inline Validation's error transition; validation rules remain at the caller.
export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="interior-field-error text-sm text-destructive">
      {message}
    </p>
  );
}
