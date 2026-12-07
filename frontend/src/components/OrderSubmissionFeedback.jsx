export function OrderSubmissionFeedback({ result }) {
  if (!result) {
    return null;
  }

  if (result.outcome === "rejected") {
    return (
      <div className="alert alert-danger" role="alert">
        <h2 className="h5">Order not accepted</h2>
        <p className="mb-0">{result.message}</p>
      </div>
    );
  }

  if (result.outcome === "unknown") {
    return (
      <div className="alert alert-warning" role="alert">
        <h2 className="h5">Order status unknown</h2>
        <p className="mb-0">{result.message}</p>
      </div>
    );
  }

  return null;
}
