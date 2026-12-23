// Short original stories with planted mistakes, and decoys that look like mistakes but are not.
// Written before the checker. "holdout" cases were not looked at while tuning; see README.md here.
const c = (id, set, chapters, expect = []) => ({ id, set, chapters, expect });
export const cases = [
c('dead-speaks', 'dev', [
  'Maren walked the wall with Orsk beside her. "The tide is wrong," said Orsk. Maren had no answer for him.',
  'They found Orsk at the foot of the stair. Orsk was dead, his lantern still burning. Maren closed his eyes.',
  'Rain came in off the flats. Maren counted the boats twice. "Four short," said Orsk, and he spat over the rail.'], [['gone', 'Orsk', 3]]),
c('dead-remembered', 'dev', [
  'Maren walked the wall with Orsk beside her. "The tide is wrong," said Orsk.',
  'Orsk died before the bells. Maren sat with him until the candle went.',
  'Maren remembered how Orsk laughed at the weather. She laid salt on his grave. Orsk had taught her the knots.']),
c('dead-ghost', 'dev', [
  'Old Pell kept the ferry. Pell never spoke before noon.',
  'Pell was killed at the crossing. Nobody rang the bell for Pell.',
  'In the dream Pell stood at the oar and smiled at her. Then she woke.']),
c('eyes-change', 'dev', [
  'Iseult Varr had grey eyes and a cough she blamed on ink. The clerk stamped her papers.',
  'At the gate the guard held up his lamp. Iseult looked back at him with brown eyes and did not blink.'], [['trait', 'Iseult', 2]]),
c('eyes-two-people', 'dev', [
  'Iseult had grey eyes. Her brother Tam kept the books.',
  'Tam lifted his head. Tam had brown eyes and their mother\'s frown. Iseult said nothing.']),
c('hair-change', 'dev', [
  'Corvane tied back his red hair before he took the helm.',
  'The wind was worse by noon. Rope burned his palms.',
  'Corvane came in from the storm, his black hair plastered flat. Nobody asked about the boat.'], [['trait', 'Corvane', 3]]),
c('hair-dyed', 'dev', [
  'Corvane tied back his red hair before he took the helm.',
  'In the wash house Corvane dyed his hair black and burned the cloth.']),
c('name-slip', 'dev', [
  'Ysolde kept the ledger. Ysolde wrote small, and the harbour trusted Ysolde with every name.',
  'By the second week Ysolde had filled nine pages. The men at the rope walk knew Ysolde by her step.',
  'At dusk Ysolda closed the book and put out the lamp.'], [['spelling', 'Ysolde', 3]]),
c('two-real-names', 'dev', [
  'Marin and Maren were cousins. Marin rowed, Maren steered. Marin sang and Maren did not.',
  'Maren took the letter. Marin took the oars. Marin saw the smoke first, then Maren did.']),
c('bridge-returns', 'dev', [
  'The company crossed Harrow Bridge at dawn. Tolls were paid. Harrow Bridge shook under the carts.',
  'Harrow Bridge burned all night. By morning Harrow Bridge was ash in the river.',
  'They went by the hill road and lost a day.',
  'Late, and out of bread, they crossed Harrow Bridge and made camp on the far side.'], [['gone', 'Harrow Bridge', 4]]),
c('bridge-ruins', 'dev', [
  'The company crossed Harrow Bridge at dawn. Harrow Bridge shook under the carts.',
  'Harrow Bridge burned all night. By morning Harrow Bridge was ash.',
  'They stopped where Harrow Bridge had been. Only the ruins of Harrow Bridge stood in the water.']),
c('clean-long', 'dev', [
  'Dovrin sharpened the pen. "Read it back," said Dovrin. Hesk read it back, slowly, and Dovrin listened with his blue eyes shut.',
  'Hesk found the second page under the grate. He brought it to Dovrin. Dovrin did not touch it.',
  'They left by the kitchen. Hesk carried the lamp. Dovrin, whose blue eyes had never been good in the dark, held his sleeve.']),
c('almost-died', 'dev', [
  'Brannoc fell from the mast. For a night they thought Brannoc was dead.',
  'Brannoc woke at noon. "Water," said Brannoc.']),
c('dead-acts', 'holdout', [
  'Sefa and Captain Rhule argued over the map. Rhule won, as Rhule always did.',
  'The arrow took him under the arm. Rhule died on the sand with the map in his fist. Sefa kept the map.',
  'Sefa burned the letter. The horses were restless.',
  'At the ford Rhule drew his sword and waded in first. Sefa followed.'], [['gone', 'Rhule', 4]]),
c('dead-in-past-tense', 'holdout', [
  'Sefa and Captain Rhule argued over the map. Rhule won.',
  'Rhule died on the sand. Sefa kept the map.',
  'It was the road Rhule had chosen, the year before. Rhule had hated this road. Sefa took it anyway.']),
c('green-to-blue', 'holdout', [
  'Nerys was the tallest of the three, with green eyes that made the priests nervous.',
  'The door was iron. The lock was not.',
  'Nerys turned. In the torchlight her eyes were blue, and she was smiling.'], [['trait', 'Nerys', 3]]),
c('grey-gray', 'holdout', [
  'Halloran had grey eyes and a borrowed coat.',
  'Halloran wept without a sound, his gray eyes fixed on the window.']),
c('beard-colour', 'holdout', [
  'Uncle Bertoft combed his white beard with two fingers. Bertoft was in no hurry.',
  'Bertoft roared with laughter until his black beard shook.'], [['trait', 'Bertoft', 2]]),
c('spelling-place', 'holdout', [
  'Every road ended at Caldermoor. Merchants cursed Caldermoor and wintered in Caldermoor.',
  'The gates of Caldermoor stood open. From Caldermoor you could see both seas.',
  'He had sworn never to return to Caldermore.'], [['spelling', 'Caldermoor', 3]]),
c('tower-falls', 'holdout', [
  'The Lantern Tower stood above the port. Sailors steered by the Lantern Tower.',
  'The Lantern Tower fell at midnight, and the sea took the stones.',
  'She climbed the Lantern Tower and lit the great lamp with her own hands.'], [['gone', 'Lantern Tower', 3]]),
c('killed-by-name', 'holdout', [
  'Aldous Finch taught them the old alphabet. "Again," said Aldous.',
  'The duke\'s men murdered Aldous in his own garden.',
  '"Again," said Aldous, and tapped the slate.'], [['gone', 'Aldous', 3]]),
c('dream-visitor', 'holdout', [
  'Aldous taught them the old alphabet. "Again," said Aldous.',
  'The duke\'s men murdered Aldous in his own garden.',
  'She dreamed that Aldous sat at the slate. "Again," said Aldous. She woke with chalk on her hands.']),
c('nickname', 'holdout', [
  'Wilhelmina Ash ran the print shop. Everyone called her Mina. Mina Ash set type faster than any man.',
  'Mina locked the shop. Wilhelmina had learned to lock everything.']),
c('clean-dialogue', 'holdout', [
  '"Kesh is a fool," said Orla. Orla had black hair cut short. Kesh had red hair and did not care who saw it.',
  '"If Kesh dies, the crown is yours," said Orla. Kesh heard every word.',
  'Kesh laughed. He pushed the red hair out of his face. "Not today," said Kesh.']),
c('eyes-after-magic', 'holdout', [
  'Tuva had brown eyes, like everyone in the valley.',
  'When she spoke the word, Tuva\'s eyes turned gold. The lamps went out.'])
];
