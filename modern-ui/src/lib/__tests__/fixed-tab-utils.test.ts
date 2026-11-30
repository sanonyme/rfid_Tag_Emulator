import { describe, it, expect } from 'vitest'
import { describeRssiSignal, estimateFixedPayload } from '../fixed-tab-utils'

describe('fixed-tab-utils', () => {
  it('estimates UPC expansion, Direct EPCs, and multiplied total reads accurately', () => {
    const res = estimateFixedPayload({
      upcList: '00012345678905,5\n00012345678912,3,AABB\n\ninvalid_no_count\n000,0',
      epcList: '3034257BF7194E4000001A85\n3034257BF7194E4000001A86,TID1,DEADBEEF\n',
      antennaCount: 2,
      deviceCount: 3,
    })

    expect(res).toEqual({
      upcLines: 2,
      upcTags: 8,
      epcTags: 2,
      uniqueTags: 10,
      totalReads: 60,
    })
  })

  it('defaults device and antenna multipliers to at least 1', () => {
    const res = estimateFixedPayload({
      upcList: '00012345678905,4',
      epcList: '',
      antennaCount: 0,
      deviceCount: 0,
    })
    expect(res.uniqueTags).toBe(4)
    expect(res.totalReads).toBe(4)
  })

  it('classifies RSSI signal strength across dBm ranges', () => {
    expect(describeRssiSignal('-30.0')).toMatchObject({ bars: 5, label: 'Strong', colorVar: '--success' })
    expect(describeRssiSignal('-45.0')).toMatchObject({ bars: 4, label: 'Good', colorVar: '--success' })
    expect(describeRssiSignal('-58.0')).toMatchObject({ bars: 3, label: 'Fair', colorVar: '--primary' })
    expect(describeRssiSignal('-68.0')).toMatchObject({ bars: 2, label: 'Weak', colorVar: '--warning' })
    expect(describeRssiSignal('-78.0')).toMatchObject({ bars: 1, label: 'Weak', colorVar: '--destructive' })
    expect(describeRssiSignal('not-a-number')).toMatchObject({ bars: 4, label: 'Good' })
  })
})
