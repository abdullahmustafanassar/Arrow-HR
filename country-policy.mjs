// Regional operating defaults only. A statutory pack must be separately
// implemented, sourced, approved and tested; metadata never enables payroll.
const packs=Object.freeze({
 EG:Object.freeze({
  country:'EG', version:'EG-office-1', scope:'operational', statutory:false,
  defaults:Object.freeze({timezone:'Africa/Cairo',currency:'EGP'})
 })
});
export const manualPack=Object.freeze({country:'custom',version:'custom-1',scope:'manual',statutory:false,defaults:Object.freeze({})});
export const listedPacks=Object.freeze([manualPack,...Object.values(packs)]);
export const lookupPack=country=>listedPacks.find(p=>p.country===country);
export const displayPolicy=s=>({timezone:s.timezone,currency:s.currency,locale:s.locale,workweek:s.workweek,leaveDays:s.leaveDays,attendanceMode:s.attendanceMode,deviceRequired:s.deviceRequired});
