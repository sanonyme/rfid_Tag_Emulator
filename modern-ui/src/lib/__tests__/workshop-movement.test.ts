import { beforeEach, describe, expect, it } from 'vitest'
import {
  createGame,
  equipFromBag,
  handleActivity,
  interactWithProp,
  layoutFor,
  nearbyProp,
  propAt,
  propCenterX,
  receive,
  step,
} from '../../components/workshop/workshop-engine'
import { addToBag, newProfile } from '../workshop-profile'

const net = { send: () => {}, sound: false }
beforeEach(() => localStorage.clear())

describe('wing equipment and movement', () => {
  it('does not grant free wings, and equipped wings allow exactly one extra airborne jump', () => {
    const profile=newProfile()
    const game=createGame('home','Elf',0,profile)
    expect(profile.bag.filter(i=>i.item==='leaf-wings')).toHaveLength(0)
    expect(game.self.equip.wings).toBeNull()
    addToBag(profile,'leaf-wings','present')
    equipFromBag(game,'wings','leaf-wings')
    expect(game.self.equip.wings).toBe('leaf-wings')
    let now=performance.now()
    game.jumpQueued=true;step(game,1/60,now+=1000/60,true,net)
    expect(game.self.jumpV).toBeGreaterThan(0)
    while(game.self.jumpV>0) step(game,1/60,now+=1000/60,true,net)
    game.jumpQueued=true;step(game,1/60,now+=1000/60,true,net)
    expect(game.self.wingJumped).toBe(true)
    expect(game.self.jumpV).toBeGreaterThan(0)
    const velocity=game.self.jumpV
    game.jumpQueued=true;step(game,1/60,now+=1000/60,true,net)
    expect(game.self.jumpV).toBeLessThan(velocity)
    for(let i=0;i<180;i++) step(game,1/60,now+=1000/60,true,net)
    expect(game.self.lift).toBe(0)
    expect(game.self.wingJumped).toBe(false)
  })
  it('validates remote wings and preserves them across legacy equipment packets', () => {
    const game=createGame('home','Elf',0,newProfile())
    const state={id:'peer0000',t:'state' as const,name:'Peer',hat:0,x:0.5,y:0,dir:1 as const,mv:false}
    receive(game,{...state,seq:1,wg:'angel-wings'},net)
    expect(game.peers.get(state.id)?.equip.wings).toBe('angel-wings')
    receive(game,{...state,seq:2,eq:['','','']},net)
    expect(game.peers.get(state.id)?.equip.wings).toBe('angel-wings')
    receive(game,{...state,seq:3,wg:'santa-hat'},net)
    expect(game.peers.get(state.id)?.equip.wings).toBeNull()
  })
})

describe('RFID activity counters', () => {
  it('counts individual tags and separates Fixed and Handheld runs', () => {
    const game=createGame('home','Elf',0,newProfile())
    handleActivity(game,{kind:'tags-sent',count:25,source:'fixed'},net,10_000)
    handleActivity(game,{kind:'tags-sent',count:8,source:'handheld'},net,20_000)
    expect(game.profile.stats).toMatchObject({tags:33,sends:2,fixed:1,handheld:1})
  })
})

describe('interactive village gameplay mechanics', () => {
  it('sprints faster while holding Shift than normal walking', () => {
    const walkGame = createGame('home', 'Walk', 0, newProfile())
    const sprintGame = createGame('home', 'Sprint', 0, newProfile())
    walkGame.width = sprintGame.width = 800
    walkGame.layout = sprintGame.layout = layoutFor(800, 244)
    walkGame.self.x = sprintGame.self.x = 0.2
    walkGame.keys.right = true
    sprintGame.keys.right = true
    sprintGame.keys.sprint = true
    let now = 5000
    for (let i = 0; i < 30; i++) {
      now += 16
      step(walkGame, 1 / 60, now, true, net)
      step(sprintGame, 1 / 60, now, true, net)
    }
    expect(sprintGame.self.x).toBeGreaterThan(walkGame.self.x + 0.02)
  })

  it('detects and triggers village hotspots (campfire, snowman, tree, and Home mailbox)', () => {
    const game = createGame('home', 'Elf', 0, newProfile())
    game.width = 800
    game.layout = layoutFor(800, 244)

    const fireX = propCenterX(game, 'campfire')
    game.self.x = fireX / game.width
    expect(nearbyProp(game, true)?.prop).toBe('campfire')
    expect(propAt(game, fireX, game.layout.groundY - 12, true)).toBe('campfire')

    game.self.dizzyUntil = 99_999
    expect(interactWithProp(game, 'campfire', net, 10_000)).toBe(true)
    expect(game.self.dizzyUntil).toBe(0)
    expect(game.self.buffSpeed).toBeGreaterThan(1)
    expect(interactWithProp(game, 'campfire', net, 10_500)).toBe(false)

    const snowX = propCenterX(game, 'snowman')
    game.self.x = snowX / game.width
    game.self.lastSnow = 10_000
    expect(nearbyProp(game, false)?.prop).toBe('snowman')
    expect(interactWithProp(game, 'snowman', net, 12_000)).toBe(true)
    expect(game.self.lastSnow).toBe(-Infinity)

    const mailX = propCenterX(game, 'mailbox')
    game.self.x = mailX / game.width
    expect(nearbyProp(game, true)?.prop).toBe('mailbox')
    expect(nearbyProp(game, false)).toBeNull()

    game.self.x = game.layout.treeCx / game.width
    expect(nearbyProp(game, false)?.prop).toBe('tree')
    expect(interactWithProp(game, 'tree', net, 15_000)).toBe(true)
    expect(game.celebrateUntil).toBeGreaterThan(15_000)
  })

  it('spawns and lets the elf catch a drifting wishing star', () => {
    const game = createGame('home', 'Elf', 0, newProfile())
    game.width = 800
    game.layout = layoutFor(800, 244)
    game.self.x = 0.5
    game.wishingStar = { x: 0.5, y: game.layout.groundY - 20, phase: 0, born: 1000 }
    step(game, 1 / 60, 1016, true, net)
    expect(game.wishingStar).toBeNull()
    expect(game.particles.length).toBeGreaterThan(0)
    expect(game.floaters.length).toBeGreaterThan(0)
  })
})
