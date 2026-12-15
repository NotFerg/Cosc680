const priceFormat = new Intl.NumberFormat("en-NZ", {
  style: "currency",
  currency: "NZD",
});

export default function MenuItemRow({
  item,
  onAdd,
  canAdd = true,
  onDecrease,
  quantity = 0,
}) {
  return (
    <li className='list-group-item d-flex align-items-start gap-3 py-2 bg-transparent'>
      <span
        className='ratio ratio-1x1 flex-shrink-0 rounded-3 bg-dark ps-1'
        style={{ width: "3.5rem" }}
        aria-hidden='true'
      />
      <div className='flex-grow-1 text-break'>
        <h3 className='h6 albert-sans-300 mb-0'>{item.name}</h3>
        <p className='mb-0 albert-sans-300'>
          {priceFormat.format(item.price_nzd)}
        </p>

        {item.description && (
          <p className='small albert-sans-400 mt-1 mb-0'>{item.description}</p>
        )}

        {item.is_available === false && (
          <span className='badge albert-sans-400 mt-1'>Sold out</span>
        )}
      </div>

      {onAdd && (
        <div className='d-flex align-items-center gap-2 flex-shrink-0'>
          <button
            type='button'
            className='btn btn-sm'
            disabled={item.is_available !== true || !canAdd}
            onClick={() => onAdd(item)}
          >
            +
          </button>
          {quantity > 0 && (
            <>
              <button
                type='button'
                className='btn btn-sm'
                disabled={!canAdd}
                aria-label={`Decrease quantity of ${item.name}`}
                onClick={() => onDecrease(quantity)}
              >
                −
              </button>

              <span className='albert-sans-300'>{quantity}</span>
            </>
          )}
        </div>
      )}
    </li>
  );
}
