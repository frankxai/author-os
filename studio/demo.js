import {create, addClaim, propose} from '../bin/canon.js';

const story = `# The Bell Register

## I. The missing column

The city paid Ada by the name. A child brought half as much as a man, unless the child had served an apprenticeship, in which case she could put the trade in the margin and claim the full amount.

On Monday her mother came in with a name written on the back of a tea label.

“Tom Vale,” Ada read. “Trade?”

Her mother gave her a look. Ada had eaten her supper off plates her brother had made.

“He’s drowned,” said Nell. “Pay me the burial money and I’ll have him a stone by Sunday.”

Behind Nell the harbour bell hung low enough for a tall man to touch the lip. The book allowed a death on the word of two witnesses. For a loss at sea, one witness and the bell would do.

“I heard it last night,” Nell said.

Ada had slept in the office, her cheek against the ruled page. She had heard the mice taking the paste off the spines.

She was afraid of what the ink would do.

“Come back tomorrow.”

In the register there was a column for the drowned and a column for the recovered. The space between them was the width of a nib.

## II. Salt

On Tuesday the tide brought up a crate of plates. The top one had a blue thumbprint just inside the rim. Tom put one there for the thumb of the person washing up.

“He’s across the water,” said Ivo, the ferryman. “I’d stake the boat on it.”

“Then go and fetch him.”

“Your mother’s got the fare.”

Ada paid him out of the box for infants. She entered the sum in pencil.

When Ivo had gone she climbed onto the stool beneath the bell. The clapper was gone. A thread of blue wool had caught on the pin. She wound it round the end of her finger until the tip went white.

## III. The return

On Wednesday a boy from the ferry brought her a dish of salt. Under the salt lay the iron tongue of the bell and a bill for three days’ work at the kiln on the far bank. Monday, Tuesday, Wednesday. Tom had signed each day with the careless loop that always took in part of the next man’s name.

Nell came at closing time. Ada put the bill on the desk.

“Did you hear it?” she asked.

Nell bent to the book. With one wet finger she rubbed out the cost of the crossing.

“Put me down for the full amount,” she said. “I was apprenticed.”

Ada ruled a third column. At the top, in a hand small enough to leave room for one more letter, she wrote FARE.
`;

export function demo() {
  let state = create('The Bell Register', story);
  const claims = [
    ['witness','proof','Two witnesses','rule',1,'two witnesses'],
    ['sea','proof','One witness and the bell','exception',1,'one witness and the bell',{rule:'witness'}],
    ['nell','tom.fate','Drowned','belief',1,'“He’s drowned,” said Nell.',{holder:'Nell'}],
    ['account','bell.sound','Nell reports hearing it','reader',1,'“I heard it last night,”'],
    ['silence','bell.sound','What did Nell hear?','mystery',1,'She had heard the mice'],
    ['hidden','tom.fate','Alive','secret',1,'Tom Vale',{holder:'Author stipulation • name is a locator only'}],
    ['ivo','tom.fate','Alive','belief',2,'“He’s across the water,”',{holder:'Ivo'}],
    ['fare','fare.record','Pencilled','fact',2,'She entered the sum in pencil.'],
    ['iron','bell.clapper','Absent','fact',2,'The clapper was gone.'],
    ['bill','tom.fate','Signed on the far bank','reader',3,'Tom had signed each day'],
    ['found','bell.clapper','Recovered','fact',3,'Under the salt lay the iron tongue',{after:['iron']}],
    ['erasure','fare.record','Erased','fact',3,'she rubbed out the cost of the crossing.',{after:['fare']}]
  ];
  for (const [id,key,value,scope,chapter,quote,extra] of claims)
    state = addClaim(state,{id,key,value,scope,chapter,quote,...extra},'Fixture author');
  const old = 'She was afraid of what the ink would do.';
  const patches = [
    {editor:'Line editor',old,new:'She took the nib out of the pen.',reason:'Let Ada interrupt the work. The loose nib gives the last sentence of the chapter a second meaning. The gesture may make Ada seem composed and hides her fear.'},
    {editor:'Developmental editor',old,new:'Ada turned the book so her mother could see the two columns.',reason:'Share the decision with Nell earlier. This competes with the line edit and changes who holds the power.'},
    {editor:'Continuity test',old:'A thread of blue wool had caught on the pin.',new:'The clapper knocked against her wrist.',claim:'iron',value:'Present',chapter:2,reason:'Deliberate contradiction. The clapper is absent until the ferry returns.'},
    {editor:'Dialogue editor',old:'Pay me the burial money and I’ll have him a stone by Sunday.',new:'He’ll have his stone by Sunday. I want the money today.',claim:'nell',value:'Drowned',scope:'belief',holder:'Nell',chapter:1,reason:'Test a firmer demand. Nell can believe Tom drowned even while he works across the water.'}
  ].map(p => propose(state,p));
  const relationships = [
    {from:'Ada',to:'Nell',label:'Daughter • controls her mother’s payment'},
    {from:'Nell',to:'Tom',label:'Mother • claims burial money in his name'},
    {from:'Ada',to:'Tom',label:'Sister • recognizes his maker’s mark'},
    {from:'Ada',to:'Ivo',label:'Hires him with money owed to others'}
  ];
  const events = [
    {day:1,weekday:'Monday',chapter:1,title:'The claim',detail:'Nell asks for burial money. Nell alone reports hearing the bell.'},
    {day:2,weekday:'Tuesday',chapter:2,title:'The crossing',detail:'Ada borrows from the infants’ fund. The bell has no clapper.'},
    {day:3,weekday:'Wednesday',chapter:3,title:'The erasure',detail:'The ferry brings evidence. Nell erases the fare, leaving Ada to account for it.'}
  ];
  return {state,patches,relationships,events};
}
