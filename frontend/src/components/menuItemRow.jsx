const priceFormat = new Intl.NumberFormat("en-NZ", {
  style: "currency",
  currency: "NZD",
});

export default function MenuItemRow({
  item,
  onAdd,
  canAdd = true,
}) {
  return (
    <li className='list-group-item d-flex align-items-start gap-3 py-2'>
      <span
        className='ratio ratio-1x1 flex-shrink-0 rounded-3 bg-dark ps-1'
        style={{ width: "3.5rem" }}
        aria-hidden='true'
      />
      <div className='flex-grow-1 text-break'>
        <h3 className='h6 fw-semibold mb-0'>
          {item.name}
        </h3>
        <p className='mb-0'>
          {priceFormat.format(item.price_nzd)}
        </p>

        {item.description && (
          <p className='small text-body-secondary mt-1 mb-0'>
            {item.description}
          </p>
        )}

        {item.is_available === false && (
          <span className='badge text-bg-secondary mt-1'>
            Sold out
          </span>
        )}
      </div>

      {onAdd && (
        <button
          type='button'
          className='btn btn-outline-primary btn-sm flex-shrink-0'
          disabled={item.is_available !== true || !canAdd}
          onClick={() => onAdd(item)}
        >
          Add to order
        </button>
      )}
    </li>
  );
}
