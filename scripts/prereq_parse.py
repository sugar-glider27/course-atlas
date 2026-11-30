"""Parse UCSD catalog prerequisite sentences into structured expressions.

The parser is deliberately conservative. It returns (expression, verification, notes):

- verification "auto-parsed": every word was understood and the grouping is explicit.
- verification "needs-review": the grouping was inferred, some text was not understood, or the
  sentence contains conditions (grades, concurrency, exams) whose scope is unclear.

Grouping policy:
1. Parentheses group explicitly.
2. A comma or semicolon followed by "and"/"or" joins the larger groups ("A or B, and C").
3. Where "and" and "or" mix with no comma or parentheses ("A or B and C or D"), OR binds
   tighter: (A or B) and (C or D). This matches how UCSD departments usually write such
   sentences, but the result is always marked needs-review.
Text that is not understood becomes an {"type": "unknown"} node. It is never dropped, and an
unknown condition is never treated as satisfied by the app.
"""
import re

# Enrollment restrictions, credit rules and grading notes are recorded elsewhere (restrictionText,
# creditExclusionText). They are not academic prerequisites, so these clauses are skipped.
RESTRICTION = re.compile(
    r"restricted to|space permits|major codes?\b|\bmajors? only\b|\bS/U grades? only\b|distance education|"
    r"department stamp|not receive credit|\bP/NP\b|enrollment (?:is )?limited|priority|"
    r"students? (?:will be|are) allowed|may be considered|undergraduates only|open to",
    re.I,
)
STANDING = re.compile(r"\b(upper[- ]division|graduate|senior|junior|sophomore|lower[- ]division)\s+standing\b", re.I)
PERMISSION = re.compile(
    r"\b(?:consent|approval|permission) of (?:the )?(?:instructor|department|program)|instructor approval|"
    r"department(?:al)? approval|instructor consent", re.I)
OVERRIDE = re.compile(r"^(?:students (?:who have not (?:completed|taken)|without)|nongraduate students|undergraduates?|all other students)\b.*?\bmay enroll\b", re.I)
# Whole sentences or semicolon parts that never contain academic prerequisites, even when they name
# courses: credit rules, recommendations and section logistics.
SKIP = re.compile(r"not receive credit|units? of credit|credit (?:will )?not be|duplicate credit|encouraged|recommended|"
                  r"cleared to enroll|application for|must be filed|^all other students|space permits|coscheduled|"
                  r"^prerequisite courses must", re.I)
# Comma-separated phrases inside a sentence that restrict enrollment rather than require courses
# ("Seventh College students only, completion of SYN 1/1R, must be taken for a letter grade").
RESTRICTIVE_PHRASE = re.compile(r"^(?:restricted to\b.*|.*\bstudents only|.*\bletter grade\b.*)$", re.I)
BLANKET_GRADE = re.compile(r"^prerequisite courses must (?:have been|be) completed with a (?:minimum )?grade of ([ABCD][+\-–−]?) or better", re.I)
EXAM_PHRASE = re.compile(
    r"(?:Math(?:ematics)? Placement Exam(?:ination)?(?: qualifying score)?|"
    r"(?:AP|IB|SAT)(?: [A-Z][A-Za-z]*)+ (?:exam )?(?:sub)?score of \d(?:\s*(?:or|-|–)\s*\d)?(?: \([^)]*\))?)")
TRAILING_PERMISSION = re.compile(rf",?\s*\bor\s+(?:the\s+)?({PERMISSION.pattern})\s*$", re.I)
EXAM = re.compile(r"\b(?:placement (?:exam|test)|AP [A-Z][\w ]*?(?:exam|score)|score of \d|qualifying score|MPE|AWP|exam)\b", re.I)
GRADE = re.compile(r"\b(?:a )?(?:minimum )?grade of ([ABCD][+\-–−]?) or (?:better|higher)\b", re.I)
CONCURRENT = re.compile(r"\bconcurrent(?:ly)?\b|\bmay be taken concurrently\b|\bprior or concurrent\b", re.I)
EQUIVALENT = re.compile(r"\bor (?:its |an |their )?equivalents?\b|\bor equivalent (?:course|experience|preparation)s?\b", re.I)

CODE = re.compile(r"\b([A-Z]{2,5}|[A-Z][a-z]{2,4}(?= \d)) (\d{1,3}[A-Z]{0,3})((?:-[A-Z]{1,2})*)(/R)?\b")
BARE = re.compile(r"\b(\d{1,3}[A-Z]{0,3})((?:-[A-Z]{1,2})*)(/R)?\b")
FILLER = re.compile(
    r"\b(?:prerequisites?|and/or|both|either|completion|completed|satisfactory|of|in|the|a|an|"
    r"courses?|students? must have|with|recommended|required|is|are|also|one|previous|prior|"
    r"enrollment|equivalent|their)\b|[.:]", re.I)


def course_node(dept: str, number: str, seq: str, remote: str | None) -> dict:
    numbers = [number] + [re.match(r"\d+", number)[0] + x for x in seq.strip("-").split("-")] if seq else [number]
    nodes = []
    for n in numbers:
        base = {"type": "course", "courseId": f"{dept} {n}"}
        nodes.append({"type": "any", "children": [base, {"type": "course", "courseId": f"{dept} {n}R"}]} if remote else base)
    return nodes[0] if len(nodes) == 1 else {"type": "all", "children": nodes}


TOKEN = re.compile(
    rf"(?P<ph>§\d+)|(?P<lp>\()|(?P<rp>\))|(?P<sep>[,;])|(?P<and>\band\b)|(?P<or>\bor\b)|"
    rf"(?P<code>{CODE.pattern})|(?P<bare>{BARE.pattern})|"
    rf"(?P<perm>(?i:{PERMISSION.pattern}))|(?P<stand>(?i:{STANDING.pattern}))|(?P<word>[^\s(),;]+)")


def tokenize(text: str, state: dict) -> list:
    """Turn a clause into atoms (nodes), operators ("and", "or", ","), parentheses and leftover words.

    A bare number ("or 31AH") takes the most recent department ("MATH 18 or 31AH").
    """
    tokens: list = []
    for m in TOKEN.finditer(text):
        kind = m.lastgroup
        if m["ph"] is not None:
            tokens.append(state["placeholders"][int(m["ph"][1:])])
        elif m["code"] is not None:
            cm = CODE.fullmatch(m["code"])
            state["dept"] = cm[1].upper()
            tokens.append(course_node(state["dept"], cm[2], cm[3], cm[4]))
        elif m["bare"] is not None and state.get("dept"):
            bm = BARE.fullmatch(m["bare"])
            tokens.append(course_node(state["dept"], bm[1], bm[2], bm[3]))
        elif m["perm"] is not None:
            tokens.append({"type": "permission", "description": m["perm"]})
        elif m["stand"] is not None:
            tokens.append({"type": "standing", "minimum": m["stand"].split()[0].lower().replace(" ", "-")})
        elif kind in ("lp", "rp"):
            tokens.append(kind)
        elif kind == "sep":
            tokens.append(",")
        elif kind in ("and", "or"):
            tokens.append(kind)
        elif not FILLER.fullmatch(m[0]):
            tokens.append(("word", m[0]))
    return tokens


def combine(op: str, children: list) -> dict:
    flat = []
    for c in children:
        flat += c["children"] if c["type"] == op else [c]
    return flat[0] if len(flat) == 1 else {"type": op, "children": flat}


def parse_level(tokens: list, notes: list) -> dict | None:
    """Parse one parenthesis level. Returns a node, or None if the level has no atoms."""
    # Resolve parentheses first.
    items: list = []
    i = 0
    while i < len(tokens):
        t = tokens[i]
        if t == "lp":
            depth, j = 1, i + 1
            while j < len(tokens) and depth:
                depth += {"lp": 1, "rp": -1}.get(tokens[j], 0) if isinstance(tokens[j], str) else 0
                j += 1
            inner = parse_level(tokens[i + 1:j - 1], notes)
            if depth:
                notes.append("unbalanced parentheses")
            if inner:
                items.append(inner)
            i = j
            continue
        if t == "rp":
            notes.append("unbalanced parentheses")
        else:
            items.append(t)
        i += 1

    words = [x[1] for x in items if isinstance(x, tuple)]
    items = [x for x in items if not isinstance(x, tuple)]
    if words:
        notes.append("unrecognized text: " + " ".join(words))

    # Split into comma segments; a segment may start with the conjunction that joins it.
    segments: list[list] = [[]]
    for x in items:
        if x == ",":
            segments.append([])
        else:
            segments[-1].append(x)
    segments = [s for s in segments if s]
    joins = []
    parsed = []
    for s in segments:
        lead = s[0] if s[0] in ("and", "or") else None
        body = s[1:] if lead else s
        joins.append(lead)
        node = parse_flat(body, notes)
        if node:
            parsed.append(node)
    if not parsed:
        return None
    if len(parsed) == 1:
        return parsed[0]
    ops = {j for j in joins[1:] if j}
    if len(ops) == 1:
        op = ops.pop()
        # "A, B, and C" uses the final conjunction for the whole list.
        return combine("all" if op == "and" else "any", parsed)
    if not ops:
        # "MATH 18, MATH 20C" with no conjunction: a list of requirements; read as all, flagged.
        notes.append("comma list without a conjunction read as 'all'")
        return combine("all", parsed)
    notes.append("mixed conjunctions after commas; OR grouped inside AND")
    return group_or_inside_and(parsed, ["and" if j is None else j for j in joins[1:]])


def group_or_inside_and(atoms: list, ops: list) -> dict:
    groups, current = [], [atoms[0]]
    for op, atom in zip(ops, atoms[1:]):
        if op == "or":
            current.append(atom)
        else:
            groups.append(combine("any", current))
            current = [atom]
    groups.append(combine("any", current))
    return combine("all", groups)


def parse_flat(body: list, notes: list) -> dict | None:
    atoms, ops = [], []
    for x in body:
        if x in ("and", "or"):
            if atoms and len(ops) < len(atoms):
                ops.append(x)
        else:
            if len(ops) < len(atoms):
                ops.append("and")  # two atoms with no operator: "MATH 20C 31BH" style typo
                notes.append("adjacent conditions without a conjunction read as 'and'")
            atoms.append(x)
    if not atoms:
        return None
    ops = ops[: len(atoms) - 1]
    if len(set(ops)) > 1:
        notes.append("'and' and 'or' mixed without commas or parentheses; OR grouped inside AND")
    return group_or_inside_and(atoms, ops)


def split_clauses(text: str) -> list[str]:
    return [c.strip() for c in re.split(r"(?<=[A-Za-z0-9)\]])\.\s+(?=[A-Z(])|(?<=\.)\s*$", text) if c.strip(" .")]


def prepare(part: str, state: dict) -> str:
    """Rewrite catalog idioms into the plain grammar the tokenizer understands."""
    t = re.sub(r"\b([A-Z]{2,5} \d{1,3}) ([A-Z]{1,2})(?=[\s,.;)]|$)", r"\1\2", part)  # "MATH 31 AH" typo
    # "MATH 20C (or MATH 21C)" → "(MATH 20C or MATH 21C)"
    t = re.sub(r"\b([A-Z]{2,5} \d{1,3}[A-Z]{0,3}(?:/R)?) \(or ([^()]+)\)", r"(\1 or \2)", t)
    # "one of A, B, or C" → "(A or B or C)" up to the end of the part.
    t = re.sub(r"\b(?:one|any) of (.+)$", lambda m: "(" + re.sub(r",\s*(?:or\s+)?", " or ", m[1]) + ")", t)
    t = re.sub(r"\beither\b", "", t)
    # "SYN 1/1R" → "(SYN 1 or SYN 1R)"
    t = re.sub(r"\b([A-Z]{2,5}) (\d{1,3}[A-Z]{0,3})/(\d{1,3}[A-Z]{0,3})\b", r"(\1 \2 or \1 \3)", t)

    def placeholder(m):
        state["placeholders"].append({"type": "exam", "description": m[0]})
        return f"§{len(state['placeholders']) - 1}"
    return EXAM_PHRASE.sub(placeholder, t)


def parse_part(part: str, clause: str, notes: list) -> dict | None:
    local: list[str] = []
    state: dict = {"placeholders": []}
    grade = GRADE.search(part)
    part = GRADE.sub("", part)
    concurrent = bool(CONCURRENT.search(part))
    part = CONCURRENT.sub("", part)
    equivalent = bool(EQUIVALENT.search(part))
    part = EQUIVALENT.sub("", part)
    part = prepare(part, state)
    node = parse_level(tokenize(part, state), local) if part.strip(" ,;") else None
    if node is None:
        return None
    if state["placeholders"]:
        local.append("an examination or placement route is included; scores are checked by hand")
    if grade:
        mark(node, "minimumGrade", grade[1].replace("–", "-").replace("−", "-"))
        local.append("minimum grade applied to every course in the clause")
    if concurrent:
        mark(node, "concurrentAllowed", True)
        local.append("concurrent enrollment allowed; which courses it applies to needs review")
    if equivalent:
        node = {"type": "any", "children": [node, {"type": "unknown", "rawText": "or equivalent"}]}
    if any(n.startswith("unrecognized text") for n in local):
        node = {"type": "all", "children": [node, {"type": "unknown", "rawText": clause}]}
    notes += local
    return node


def parse(text: str | None) -> tuple[dict, str, list[str]]:
    """Parse the text after "Prerequisites:" in a catalog entry."""
    if text is None:
        return {"type": "none"}, "auto-parsed", ["no prerequisite sentence in the catalog entry"]
    notes: list[str] = []
    main: list[dict] = []
    alternatives: list[dict] = []
    blanket_grade = None
    for clause in split_clauses(text):
        sentence = clause.strip(" .")
        if m := BLANKET_GRADE.search(sentence):
            blanket_grade = m[1].replace("–", "-").replace("−", "-")
        if re.fullmatch(r"none", sentence, re.I):
            continue
        if OVERRIDE.search(sentence):
            route = re.split(r"\bmay enroll\b", sentence, maxsplit=1, flags=re.I)[1]
            if PERMISSION.search(route):
                alternatives.append({"type": "permission", "description": PERMISSION.search(route)[0]})
            elif CODE.search(route) and (node := parse_part(re.sub(r"^.*?\bprerequisites? of\b", "", route), clause, notes)):
                alternatives.append(node)
                notes.append("an alternative enrollment route was parsed from prose")
            else:
                notes.append(f"enrollment alternative not understood: {sentence}")
            continue
        # Semicolons separate requirement groups ("A or B; C") but also introduce restrictions
        # ("…; restricted to undergraduates"). Drop the parts that carry no prerequisites.
        parts = []
        for x in re.split(r"\s*;\s*", sentence):
            if not x or SKIP.search(x) or (RESTRICTION.search(x) and not CODE.search(x)):
                continue
            phrases = [y for y in re.split(r",\s*", x) if y]
            if any(RESTRICTIVE_PHRASE.match(y) for y in phrases):
                # Keep only the phrases that state requirements, e.g. "completion of SYN 1/1R".
                notes.append(f"enrollment restrictions removed from: {x}")
                x = ", ".join(y for y in phrases if not RESTRICTIVE_PHRASE.match(y)) if len(phrases) > 1 else ""
            if x:
                parts.append(x)
        if not parts:
            continue
        joined = "; ".join(parts)
        if RESTRICTION.search(joined):
            notes.append(f"restriction wording inside a prerequisite clause: {joined}")
        if m := TRAILING_PERMISSION.search(joined):
            # "A or B and C, or consent of instructor": consent is an alternative to everything before it.
            alternatives.append({"type": "permission", "description": m[1]})
            joined = joined[: m.start()]
        node = parse_part(joined, clause, notes)
        if node is None:
            if joined.strip(" ,;"):
                main.append({"type": "unknown", "rawText": clause})
                notes.append(f"clause not understood: {clause}")
            continue
        main.append(node)
    if blanket_grade and main:
        for node in main:
            mark(node, "minimumGrade", blanket_grade)
        notes.append(f"a minimum grade of {blanket_grade} applies to every listed prerequisite")
    expr = combine("all", main) if main else ({"type": "none"} if not alternatives else None)
    if alternatives:
        expr = combine("any", ([expr] if expr else []) + alternatives)
    if expr["type"] == "none" and not re.fullmatch(r"\s*none\.?\s*", text, re.I):
        # Text was present but produced no condition (for example, only restrictions). That may be
        # right, but "no prerequisites" must never be asserted without a person confirming it.
        notes.append("text present but no academic condition was extracted")
    ambiguous = [n for n in notes if not n.startswith("no prerequisite")]
    return expr, ("needs-review" if ambiguous else "auto-parsed"), notes


def mark(node: dict, key: str, value) -> None:
    if node["type"] == "course":
        node[key] = value
    for child in node.get("children", []):
        mark(child, key, value)
