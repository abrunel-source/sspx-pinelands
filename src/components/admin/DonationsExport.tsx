import React from 'react'

/** Treasurer's CSV download, shown above the Donations list. The endpoint itself checks permission. */
export const DonationsExport = () => (
  <form
    method="get"
    action="/api/donations/export.csv"
    style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', margin: '0 0 20px' }}
  >
    <label style={{ display: 'grid', gap: 4 }}>
      From
      <input type="date" name="from" />
    </label>
    <label style={{ display: 'grid', gap: 4 }}>
      To
      <input type="date" name="to" />
    </label>
    <label style={{ display: 'grid', gap: 4 }}>
      Mode
      <select name="mode" defaultValue="live">
        <option value="live">Live gifts</option>
        <option value="sandbox">Test gifts</option>
        <option value="">Both</option>
      </select>
    </label>
    <button type="submit" className="btn btn--style-primary btn--size-medium">
      Download CSV
    </button>
  </form>
)
