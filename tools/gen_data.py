#!/usr/bin/env python3
"""Single source of truth -> data/core.json and generated data modules for TypeScript, Rust, Python and Go."""
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = json.load(open(os.path.join(root, 'data', 'up_tables.json')))

INT = ['very', 'really', 'so', 'extremely', 'quite', 'pretty', 'super', 'too']
adjUp = {a: T['A'][a].split('|') for a in T['ADJ'] if a in T['A']}
phraseUp = [[p, b.split('|')] for p, b in T['PH'] if p not in ('also', 'so', 'but', 'maybe')]
for e in phraseUp:
    if e[0] == 'i think that': e[1] = ['I believe that', 'in my view']
DROP = set('help helped need needed use used get got give gave change changed place show answer enough start started'.split())
wordUp = {w: T['BARE'][w].split('|') for w in T['BSAFE'] if w not in DROP}

irregPast = dict(go='went', see='saw', eat='ate', take='took', make='made', have='had', get='got', say='said', come='came', buy='bought', think='thought', know='knew', give='gave', find='found', tell='told', meet='met', send='sent', spend='spent', build='built', lose='lost', leave='left', feel='felt', keep='kept', sleep='slept', hear='heard', teach='taught', write='wrote', read='read', speak='spoke', begin='began', drive='drove', ride='rode', swim='swam', run='ran', sit='sat', stand='stood', wake='woke', bring='brought', catch='caught', fall='fell', forget='forgot', draw='drew', drink='drank', fly='flew', grow='grew', hold='held', pay='paid', put='put', sing='sang', sell='sold', win='won', wear='wore', choose='chose')
irregPast.update({'break': 'broke', 'do': 'did'})
regVerbs = 'want like watch play visit walk talk call cook clean study work travel start finish order learn listen help stay wait ask need use love enjoy try'.split()
def past_of(v):
    if v.endswith('e'): return v + 'd'
    if len(v) > 1 and v[-1] == 'y' and v[-2] not in 'aeiou': return v[:-1] + 'ied'
    return v + 'ed'
regPast = {v: past_of(v) for v in regVerbs}
def third(v):
    irr = dict(go='goes', do='does', have='has')
    if v in irr: return irr[v]
    if v.endswith(('s', 'sh', 'ch', 'x', 'z', 'o')): return v + 'es'
    if len(v) > 1 and v[-1] == 'y' and v[-2] not in 'aeiou': return v[:-1] + 'ies'
    return v + 's'
verbs3 = 'go do have want like need make take think know say come live work play eat watch look love study speak feel get use try help enjoy'.split()
thirdMap = {v: third(v) for v in verbs3}
allPast = dict(irregPast); allPast.update(regPast)
core = dict(
  int=INT, adjUp=adjUp, phraseUp=phraseUp, wordUp=wordUp,
  fixedNext='up in out on off back away along over rid ready used married lost tired better worse home there to a an the some my your it this that me him her them us from with at'.split(),
  fixedPrev='be is am are was were been get got'.split(),
  capWords='thing things people place big nice money'.split(),
  irregPast=irregPast, regPast=regPast, pastToBase={v: k for k, v in allPast.items() if k not in ('read', 'put')},
  third=thirdMap, thirdToBase={v: k for k, v in thirdMap.items()},
  aux='can could will would should must may might did do does to let let\'s make help why how what when where who if that didn\'t don\'t doesn\'t'.split(),
  subjects='i we they you he she it'.split(),
  pastWords=['yesterday', 'ago'], lastWords='night week month year weekend summer winter monday tuesday wednesday thursday friday saturday sunday'.split(),
  mass=dict(informations='information', advices='advice', furnitures='furniture', knowledges='knowledge', homeworks='homework', equipments='equipment', luggages='luggage', researches='research', feedbacks='feedback', musics='music', moneys='money', progresses='progress'),
  errPhrases=[
    ['discuss about', 'discuss', 'Discuss is followed directly by its object'], ['more better', 'better', 'Better is already comparative'], ['more easy', 'easier', 'Use easier'], ['more cheap', 'cheaper', 'Use cheaper'], ['more fast', 'faster', 'Use faster'],
    ['most easy', 'easiest', 'Use easiest'], ['i am agree', 'I agree', 'Agree is a verb, no am'], ['i am not agree', 'I do not agree', 'Use do not agree'], ['depend of', 'depend on', 'Depend takes on'], ['married with', 'married to', 'Married takes to'],
    ['explain me', 'explain to me', 'Use explain to'], ['cannot to', 'cannot', 'No to after cannot'], ['can to', 'can', 'No to after can'], ['must to', 'must', 'No to after must'], ['should to', 'should', 'No to after should'],
    ['very much people', 'very many people', 'People is countable: many'], ['many informations', 'much information', 'Information is uncountable'], ['a lot of informations', 'a lot of information', 'Information is uncountable'],
    ['listen music', 'listen to music', 'Listen takes to'], ['listen the', 'listen to the', 'Listen takes to'], ['look forward to meet', 'look forward to meeting', 'To here is a preposition: use -ing'],
            ['in the night', 'at night', 'Use at night'], ['on the night', 'at night', 'Use at night'], ['in internet', 'on the internet', 'Use on the internet'], ['good in english', 'good at English', 'Good takes at'],
    ['interested to', 'interested in', 'Interested takes in'], ['different than', 'different from', 'Different takes from'], ['suggest me', 'suggest to me', 'Use suggest to'], ['i have 20 years', 'I am 20 years old', 'Age uses be'],
    ['i am agree with', 'I agree with', 'Agree is a verb, no am'], ['peoples', 'people', 'People is already plural'], ['childrens', 'children', 'Children is already plural'], ['persons are', 'people are', 'Use people'],
    ['too much good', 'very good', 'Use very'], ['so much good', 'very good', 'Use very'], ['how much people', 'how many people', 'People is countable'], ['borrow me', 'lend me', 'Lend me, or borrow from'],
    ['i am boring', 'I am bored', 'Use bored for feelings'], ['i am interesting', 'I am interested', 'Use interested for feelings'], ['i am exciting', 'I am excited', 'Use excited for feelings'],
    ['wait for to', 'wait to', 'Wait to'], ['more than better', 'better', 'Better is already comparative'],
  ],
)
core['ladder'] = ['What is your personal experience with {T}?', 'Why does {T} matter to you, or to other people?', 'What is the biggest advantage of {T}?', 'And what is the biggest problem or difficulty with {T}?', 'Can you give a real example of {T} from your own life or country?', 'How has {T} changed in the last ten years?', 'What advice would you give a beginner about {T}?', 'How do you think {T} will look in the future?', 'If you could change one thing about {T}, what would it be, and why?', 'Sum up your view on {T} in two sentences.', "Let's go deeper on {T}: what do most people misunderstand about it?", 'What would an expert on {T} say that surprises you?', 'Who should care about {T} the most, and why?']
core['pro'] = ['Consider the benefits: this idea gives people real opportunities and builds useful skills.', 'Look at the evidence: where this idea is practised, people report better results over time.', 'Think about fairness: this idea helps those who have the least.', 'Think long-term: the cost of ignoring this idea is much higher than the cost of supporting it.', 'Look at real examples: many successful countries and companies rely on this idea.']
core['con'] = ['Consider the costs: this idea takes time and money that could be spent on something more urgent.', 'Look at the risks: this idea can have side effects that nobody plans for.', 'Think about fairness: this idea does not help everyone equally, and some people lose out.', 'Think about freedom: people should be free to choose, not forced into this idea.', 'Look at real examples: many places tried this idea and the results were disappointing.']
core['debateQ'] = ['How do you answer that?', 'Can you prove otherwise?', 'What is your strongest evidence?', 'Is that really fair?']
core['acks'] = ['Okay.', 'I see.', 'Good point.', 'Right.']
core['endWords'] = ['end', 'stop', 'finish', 'quit', 'exit', 'bye', 'goodbye', 'bye bye', 'end debate', 'end chat', 'end the chat', 'end conversation', 'end the conversation', 'stop the chat', "that's all", 'that is all', "i'm done", 'i am done', "let's stop", 'see you', 'see you later']
core['errPhrases'] = sorted(core['errPhrases'], key=lambda p: -len(p[0].split()))
json.dump(core, open(os.path.join(root, 'data', 'core.json'), 'w'), indent=1, ensure_ascii=False)
os.makedirs(os.path.join(root, 'data'), exist_ok=True)

# ---- TypeScript
open(os.path.join(root, 'ts/src/data.ts'), 'w').write('// GENERATED by tools/gen_data.py - do not edit\nexport const DATA = ' + json.dumps(core, ensure_ascii=False) + ' as const;\nexport type Data = typeof DATA;\n')
# ---- Python
open(os.path.join(root, 'python/voca_core/data.py'), 'w').write('# GENERATED by tools/gen_data.py - do not edit\nimport json\nDATA = json.loads(r"""' + json.dumps(core, ensure_ascii=False) + '""")\n')
# ---- Go
open(os.path.join(root, 'go/vocacore/data.go'), 'w').write('// GENERATED by tools/gen_data.py - do not edit\npackage vocacore\n\nconst dataJSON = `' + json.dumps(core, ensure_ascii=False).replace('`', '') + '`\n')
# ---- Rust (static tables, no dependencies)
def rs(s): return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'
def arr(a): return '&[' + ', '.join(rs(x) for x in a) + ']'
def pairs(d): return '&[' + ', '.join('(%s, %s)' % (rs(k), rs(v)) for k, v in d.items()) + ']'
def multi(d): return '&[' + ', '.join('(%s, %s)' % (rs(k), arr(v)) for k, v in d.items()) + ']'
out = ['// GENERATED by tools/gen_data.py - do not edit', '#![allow(dead_code)]']
out.append('pub static INT: &[&str] = %s;' % arr(core['int']))
out.append('pub static ADJ_UP: &[(&str, &[&str])] = %s;' % multi(core['adjUp']))
out.append('pub static PHRASE_UP: &[(&str, &[&str])] = %s;' % ('&[' + ', '.join('(%s, %s)' % (rs(p), arr(b)) for p, b in core['phraseUp']) + ']'))
out.append('pub static WORD_UP: &[(&str, &[&str])] = %s;' % multi(core['wordUp']))
for k, n in [('fixedNext', 'FIXED_NEXT'), ('fixedPrev', 'FIXED_PREV'), ('capWords', 'CAP_WORDS'), ('aux', 'AUX'), ('subjects', 'SUBJECTS'), ('pastWords', 'PAST_WORDS'), ('lastWords', 'LAST_WORDS')]:
    out.append('pub static %s: &[&str] = %s;' % (n, arr(core[k])))
for k, n in [('irregPast', 'IRREG_PAST'), ('regPast', 'REG_PAST'), ('pastToBase', 'PAST_TO_BASE'), ('third', 'THIRD'), ('thirdToBase', 'THIRD_TO_BASE'), ('mass', 'MASS')]:
    out.append('pub static %s: &[(&str, &str)] = %s;' % (n, pairs(core[k])))
for k, n in [('ladder', 'LADDER'), ('pro', 'PRO'), ('con', 'CON'), ('debateQ', 'DEBATE_Q'), ('acks', 'ACKS'), ('endWords', 'END_WORDS')]:
    out.append('pub static %s: &[&str] = %s;' % (n, arr(core[k])))
out.append('pub static ERR_PHRASES: &[(&str, &str, &str)] = &[%s];' % ', '.join('(%s, %s, %s)' % (rs(a), rs(b), rs(c)) for a, b, c in core['errPhrases']))
open(os.path.join(root, 'rust/src/data.rs'), 'w').write('\n'.join(out) + '\n')
print('ok', len(core['adjUp']), len(core['phraseUp']), len(core['wordUp']), len(core['errPhrases']))
