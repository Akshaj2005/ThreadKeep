// Includes the user's exact example snippet (with unsorted timestamps & OOC note)
// alongside two additional multi-turn threads so users can explore search, OOC filtering,
// chronological repair, and swipe browsing immediately.
export const SAMPLE_BACKUP_JSON = JSON.stringify(
  [
    {
      chat_id: '03b1a52b-e1a0-4587-a97f-e892497d362d',
      candidate_id: '3e3eb755-8212-435d-be48-49f47ed56293',
      raw_content: 'Hello\u2026 *sighs* are you here to convert?',
      create_time: '2025-12-17 11:58:17.212133+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03b1a52b-e1a0-4587-a97f-e892497d362d',
      candidate_id: '7d14b211-a043-49b0-a611-2a7322cf0b01',
      raw_content:
        'Not necessarily, I just got lost looking for the main library and ended up in this chapel.',
      create_time: '2025-12-17 11:59:42.510922+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03b1a52b-e1a0-4587-a97f-e892497d362d',
      candidate_id: '91b4c802-11de-4a2b-810e-5f4a8d2c31aa',
      raw_content:
        '*She blinks once, lowering the brass candlestick she had been polishing.* "The library is two courtyards east. Though if you made it past the iron gate in this rain, you might as well warm up by the brazier first."',
      create_time: '2025-12-17 12:00:55.104321+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03be0830-c255-48fb-b6ed-12d3494ba8ec',
      candidate_id: '0941bcd0-cefb-49d0-a0b4-a0fc771279be',
      raw_content:
        "*In the boy's dorm, the air is thick with the scent of musty wool and old wood. It's a stark contrast to the outside world, a place that seems steeped in tradition and discipline. The room is filled with small cots, each one neatly made with starched linens. The windows are high and narrow, allowing only a small slice of the outside world to penetrate the gloom.*\n\n*As you change into the uniform, you feel the weight of the heavy woolen fabric pressing down on your shoulders, like a physical manifestation of the rules that now bind you to this place.*",
      create_time: '2025-12-07 03:57:35.849562+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03be0830-c255-48fb-b6ed-12d3494ba8ec',
      candidate_id: '9c22a18c-70ff-4663-ac02-08392ebb0c0a',
      raw_content:
        '(can you just scrub off this instant and we continue on our previous one?)',
      create_time: '2025-12-07 03:40:51.055436+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03be0830-c255-48fb-b6ed-12d3494ba8ec',
      candidate_id: '2bdd19e0-ae46-426a-87ef-fc516443355d',
      raw_content:
        '*As you settle into your seat, you can feel the girl\'s gaze on you, her eyes flickering from you to the sister standing at the front of the room. She seems intrigued by you, but also wary of getting caught talking to you.*\n\n*You watch as she scribbles a response on the side of her notebook, showing it to you: "Sister Elizabeth is watching."*\n\n*You can see Sister Elizabeth peering over her glasses at the two of you, her expression stern.*',
      create_time: '2025-12-07 04:44:00.670209+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03be0830-c255-48fb-b6ed-12d3494ba8ec',
      candidate_id: '8ae5cf78-37d4-44b1-bdc9-8fea9ce1088e',
      raw_content:
        "Okk so in my previous roleplay... I arrived at the school and I was walking towards the main entrance admiring the girls thinking at least the scenery is good but somehow sister Martha standing at the entrance seemed to notice my thoughts and rained on me giving me a detention. That's when all the children gasped. But me being Axy argued that she should have mercy for it's my first day stepping in from the outside rotting world of Satan, and that God preached of mercy and forgiveness... So I shouldn't be punished on my first day especially when I'm naive and not accustomed to this world )",
      create_time: '2025-12-07 03:42:18.902114+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '03be0830-c255-48fb-b6ed-12d3494ba8ec',
      candidate_id: '4f7a129d-883c-4d70-b2a1-c6f8910e4412',
      raw_content:
        '*I lean slightly toward the edge of the desk, keeping my eyes fixed on the chalkboard while whispering back without moving my lips.* "I already survived Sister Martha at the gate. Sister Elizabeth doesn\'t scare me yet."',
      create_time: '2025-12-07 04:46:12.118004+00:00',
      tti_image_rel_path: null,
    },
    {
      chat_id: '8f4d99a1-7c2b-419c-b81e-629a11b0c430',
      turn_id: 'turn-obs-01',
      author: { author_id: 'char-vesper', is_human: false, name: 'Archivist Vesper' },
      candidates: [
        {
          candidate_id: 'cand-obs-01a',
          raw_content:
            '*Lantern light catches rows of brass astrolabes along the observatory wall.* "You are three minutes early, apprentice. Did you bring the star charts from the southern vault?"',
          create_time: '2025-11-29 21:14:02.412000+00:00',
          tti_image_rel_path: null,
        },
        {
          candidate_id: 'cand-obs-01b',
          raw_content:
            '*Vesper adjusts the brass eyepiece without turning from the dome slit.* "Close the heavy door behind you. Tonight the tide tables and the eclipse ephemeris finally align."',
          create_time: '2025-11-29 21:14:28.881000+00:00',
          tti_image_rel_path: null,
        },
      ],
      primary_candidate_id: 'cand-obs-01b',
    },
    {
      chat_id: '8f4d99a1-7c2b-419c-b81e-629a11b0c430',
      turn_id: 'turn-obs-02',
      author: { author_id: 'user-axy', is_human: true, name: 'You' },
      candidates: [
        {
          candidate_id: 'cand-obs-02a',
          raw_content:
            '*I latch the oak door and set the rolled parchment cylinder on the drafting table.* "Both volumes were sealed, so I copied the third table by hand before the bells rang."',
          create_time: '2025-11-29 21:16:09.104000+00:00',
          tti_image_rel_path: null,
        },
      ],
      primary_candidate_id: 'cand-obs-02a',
    },
    {
      chat_id: '8f4d99a1-7c2b-419c-b81e-629a11b0c430',
      turn_id: 'turn-obs-03',
      author: { author_id: 'char-vesper', is_human: false, name: 'Archivist Vesper' },
      candidates: [
        {
          candidate_id: 'cand-obs-03a',
          raw_content:
            '*She unrolls your transcript under the amber desk lamp, tracing the azimuth column with one ink-stained finger.* "Remarkably neat work under candlelight. Now tell me—did anyone else see you leave the lower wing?"',
          create_time: '2025-11-29 21:17:44.652000+00:00',
          tti_image_rel_path: null,
        },
      ],
      primary_candidate_id: 'cand-obs-03a',
    },
  ],
  null,
  2
);
