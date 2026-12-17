import VendorCard from "./VendorCard.jsx";

export default function VendorSection({ title, vendors }) {
  if (vendors.length === 0) return null;

  return (
    <section className='mb-4'>
      <h2 className='bagel-fat-one-regular'>{title}</h2>

      <div className='row g-3'>
        {vendors.map((vendor) => (
          <div className='col-6' key={vendor.id}>
            <VendorCard vendor={vendor} />
          </div>
        ))}
      </div>
    </section>
  );
}
