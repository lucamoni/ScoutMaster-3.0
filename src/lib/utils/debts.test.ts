import { describe, expect, it } from 'vitest'
import { calculateScoutDebt, getEventIdsToSettle, getScoutMonthsUpTo } from './debts'

const scout = { id: 'scout-1', quota_censimento: false, importo_censimento: null }


describe('salvataggio selettivo eventi', () => {
  it('salda solo le pendenze non pagate incluse tra gli eventi dovuti', () => {
    const updates = getEventIdsToSettle(
      [
        { evento_id: 'already-paid', riscosso: true },
        { evento_id: 'absent', riscosso: false },
        { evento_id: 'selected-unpaid', riscosso: false },
        { evento_id: 'unchecked-unpaid', riscosso: false },
        { evento_id: null, riscosso: false },
      ],
      ['selected-unpaid', 'unchecked-unpaid'],
      ['selected-unpaid']
    )

    expect(updates).toEqual(['unchecked-unpaid'])
  })
})

describe('mensilità scout esigibili', () => {
  it('non chiede mensilità prima di novembre', () => {
    expect(getScoutMonthsUpTo(new Date(2026, 9, 31))).toEqual([])
  })

  it('include progressivamente novembre-giugno', () => {
    expect(getScoutMonthsUpTo(new Date(2026, 10, 1))).toEqual(['novembre'])
    expect(getScoutMonthsUpTo(new Date(2027, 0, 1))).toEqual(['novembre', 'dicembre', 'gennaio'])
    expect(getScoutMonthsUpTo(new Date(2027, 6, 1))).toHaveLength(8)
  })
})

describe('calcolo pendenze', () => {
  it('somma solo mensilità, censimento ed eventi non pagati', () => {
    const result = calculateScoutDebt({
      scout,
      quote: [{ ragazzo_id: scout.id, anno_scout: '2026/2027', novembre: true, dicembre: false }],
      events: [{ id: 'event-1', nome_evento: 'Campo', quota_standard: 40 }],
      participations: [
        { ragazzo_id: scout.id, evento_id: 'event-1', riscosso: false, quota_dovuta: 35, stato_presenza: 'Presente' },
        { ragazzo_id: scout.id, evento_id: 'event-2', riscosso: true, quota_dovuta: 100 },
      ],
      currentYear: '2026-2027',
      activeMonths: ['novembre', 'dicembre'],
      monthlyFee: 10,
      censusFee: 45,
    })

    expect(result.unpaidMonths).toEqual(['dicembre'])
    expect(result.quoteDebt).toBe(10)
    expect(result.eventiDebt).toBe(35)
    expect(result.censimentoDebt).toBe(45)
    expect(result.totalDebt).toBe(90)
    expect(result.pendenzeCount).toBe(3)
  })

  it('rispetta quota evento standard, censimento personalizzato e importi zero', () => {
    const result = calculateScoutDebt({
      scout: { ...scout, importo_censimento: 30 },
      quote: [],
      events: [{ id: 'event-1', nome_evento: 'Uscita', quota_standard: 20 }],
      participations: [{ ragazzo_id: scout.id, evento_id: 'event-1', riscosso: false, quota_dovuta: null, stato_presenza: 'Presente' }],
      currentYear: '2026-2027',
      activeMonths: [],
      monthlyFee: 10,
      censusFee: 45,
    })

    expect(result.eventiDebt).toBe(20)
    expect(result.censimentoDebt).toBe(30)
    expect(result.totalDebt).toBe(50)
  })


  it('non conteggia presenze vuote o assenti e include Presenti/Pendolari anche in maiuscolo', () => {
    const result = calculateScoutDebt({
      scout: { ...scout, quota_censimento: true },
      quote: [],
      events: [
        { id: 'empty', nome_evento: 'Vuota', quota_standard: 10 },
        { id: 'absent', nome_evento: 'Assente', quota_standard: 10 },
        { id: 'present', nome_evento: 'Presente', quota_standard: 10 },
        { id: 'commuter', nome_evento: 'Pendolare', quota_standard: 10 },
        { id: 'legacy', nome_evento: 'Presente legacy', quota_standard: 10 },
        { id: 'legacy-commuter', nome_evento: 'Pendolare legacy', quota_standard: 10 },
      ],
      participations: [
        { ragazzo_id: scout.id, evento_id: 'empty', riscosso: false, quota_dovuta: 10, stato_presenza: null },
        { ragazzo_id: scout.id, evento_id: 'absent', riscosso: false, quota_dovuta: 10, stato_presenza: 'ASSENTE' },
        { ragazzo_id: scout.id, evento_id: 'present', riscosso: false, quota_dovuta: 10, stato_presenza: 'Presente' },
        { ragazzo_id: scout.id, evento_id: 'commuter', riscosso: false, quota_dovuta: 10, stato_presenza: 'Pendolare' },
        { ragazzo_id: scout.id, evento_id: 'legacy', riscosso: false, quota_dovuta: 10, stato_presenza: 'PRESENTE' },
        { ragazzo_id: scout.id, evento_id: 'legacy-commuter', riscosso: false, quota_dovuta: 10, stato_presenza: 'PENDOLARE' },
      ],
      currentYear: '2026-2027',
      activeMonths: [],
      monthlyFee: 10,
      censusFee: 45,
    })

    expect(result.unpaidEventDetails.map(item => item.eventoId)).toEqual([
      'present', 'commuter', 'legacy', 'legacy-commuter',
    ])
    expect(result.eventiDebt).toBe(40)
  })

  it('non propaga NaN o importi negativi nei totali', () => {
    const result = calculateScoutDebt({
      scout: { ...scout, importo_censimento: -5 },
      quote: [],
      events: [{ id: 'event-1', nome_evento: 'Uscita', quota_standard: 15 }],
      participations: [{ ragazzo_id: scout.id, evento_id: 'event-1', riscosso: false, quota_dovuta: Number.NaN, stato_presenza: 'Presente' }],
      currentYear: '2026-2027',
      activeMonths: ['novembre'],
      monthlyFee: Number.NaN,
      censusFee: 45,
    })

    expect(result.quoteDebt).toBe(0)
    expect(result.eventiDebt).toBe(15)
    expect(result.censimentoDebt).toBe(45)
    expect(result.totalDebt).toBe(60)
  })
})

describe('coerenza panoramica e salda ora', () => {
  it('usa la tariffa della quota importata nei debiti e preserva l’esenzione', () => {
    const input = { scout: { ...scout, quota_censimento: true }, events: [], participations: [], currentYear: '2025-2026', activeMonths: ['novembre', 'dicembre'] as const, monthlyFee: 10, censusFee: 45 }
    const historical = calculateScoutDebt({ ...input, activeMonths: [...input.activeMonths], quote: [{ ragazzo_id: scout.id, anno_scout: '2025-2026', importo_mensile: 8, novembre: true }] })
    expect(historical.quoteDebt).toBe(8)
    expect(historical.monthlyQuotaAmount).toBe(8)
    expect(calculateScoutDebt({ ...input, activeMonths: [...input.activeMonths], quote: [{ ragazzo_id: scout.id, anno_scout: '2025-2026', importo_mensile: 0 }] }).quoteDebt).toBe(0)
  })
  it('mantiene gli arretrati a settembre e distingue anni passati e futuri', () => {
    expect(getScoutMonthsUpTo(new Date(2026, 8, 28), '2025/2026')).toHaveLength(8)
    expect(getScoutMonthsUpTo(new Date(2026, 8, 28), '2026-2027')).toEqual([])
    expect(getScoutMonthsUpTo(new Date(2026, 9, 1), '2025-2026')).toHaveLength(8)
    expect(getScoutMonthsUpTo(new Date(2026, 9, 1), '2026-2027')).toEqual([])
  })

  it('unisce quote legacy, rispetta esenzioni e non addebita assenti o eventi eliminati', () => {
    const result = calculateScoutDebt({
      scout: { ...scout, importo_censimento: 0 },
      quote: [
        { ragazzo_id: scout.id, anno_scout: '2025/2026', novembre: true },
        { ragazzo_id: scout.id, anno_scout: '2025-2026', dicembre: true },
      ],
      events: [{ id: 'e', nome_evento: 'Campo', quota_standard: 100 }],
      participations: [
        { ragazzo_id: scout.id, evento_id: 'e', riscosso: false, quota_dovuta: 0, stato_presenza: 'Presente' },
        { ragazzo_id: scout.id, evento_id: 'e', riscosso: false, quota_dovuta: 100, stato_presenza: 'Assente' },
        { ragazzo_id: scout.id, evento_id: 'deleted', riscosso: false, quota_dovuta: 100 },
      ],
      currentYear: '2025-2026', activeMonths: ['novembre', 'dicembre'], monthlyFee: 10, censusFee: 45,
    })
    expect(result.totalDebt).toBe(0)
    expect(result.unpaidMonths).toEqual([])
    expect(result.unpaidEventDetails).toHaveLength(1)
  })
})
