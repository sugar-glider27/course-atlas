import { describe, expect, it } from 'vitest'
import { csvCell, planToCsv } from '../../src/engine/planning/exportCsv'
import { addPlacement } from '../../src/engine/planning/plan'
import { parseCsv } from '../../src/storage/historyCsv'
import { catalogOf, course, student } from '../fixtures'

describe('plan CSV export', () => {
  it('neutralizes spreadsheet formulas and quotes special characters', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell('a, b')).toBe('"a, b"')
    expect(csvCell('plain')).toBe('plain')
  })

  it('exports one row per placement in chronological order with notes', () => {
    const cat = catalogOf([course('A 1'), course('B 100')])
    const p = student([])
    p.plans[0].terms = ['2027-WI', '2027-SP']
    addPlacement(p.plans[0], 'B 100', '2027-SP', cat.byId.get('B 100'))
    addPlacement(p.plans[0], 'A 1', '2027-WI', cat.byId.get('A 1'))
    p.notes['A 1'] = '=cmd|evil'
    const rows = parseCsv(planToCsv({ plan: p.plans[0], profile: p, byId: cat.byId, offeringsByCourse: new Map(), issues: [], requirementHits: new Map() }))
    expect(rows.map((r) => r[2])).toEqual(['course_code', 'A 1', 'B 100'])
    expect(rows[1][8]).toBe("'=cmd|evil")
  })
})
