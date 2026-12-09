import "./TextField.css";

export default function TextField({
  label,
  name,
  type = "text",
  autoComplete,
  required,
}) {
  return (
    <div className='form-floating my-3'>
      <input
        id={name}
        type={type}
        className='form-control'
        name={name}
        placeholder={label}
        autoComplete={autoComplete}
        required={required}
      />
      <label htmlFor={name}>{label}</label>
    </div>
  );
}
