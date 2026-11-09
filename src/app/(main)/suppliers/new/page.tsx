import SupplierEdit from "../[id]/page";
export default function NewSupplier() {
  return <SupplierEdit params={Promise.resolve({ id: "new" })} />;
}
