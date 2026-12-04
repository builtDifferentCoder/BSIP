type PermanentAddress = {
  permanentAddress?: string;
  tehsil?: string;
  city?: string;
  cityOther?: string;
  district?: string;
  districtOther?: string;
  province?: string;
};

export function composePermanentAddress(address: PermanentAddress): string {
  return [
    address.permanentAddress, address.tehsil,
    address.city === 'Other' ? address.cityOther : address.city,
    address.district === 'Other' ? address.districtOther : address.district,
    address.province,
  ].map((part) => part?.trim()).filter(Boolean).join(', ');
}
