import "./Button.css";

export default function AuthSubmitButton({ children, disabled }) {
  return (
    <button
      type='submit'
      className='btn btn-lg chow-button auth__submit d-block mx-auto mt-3'
      disabled={disabled}
    >
      {children}
    </button>
  );
}
