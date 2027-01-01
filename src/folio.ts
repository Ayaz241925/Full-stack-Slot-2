import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import {
  IsString,
  Length,
  Matches,
  Min,
  IsOptional,
  IsInt,
  IsIn,
} from "class-validator";
import {
  Position,
  collection,
  analyse,
  remaining,
  collectionVersion,
  modelVersion,
} from "./evidence";
export class Login {
  @IsIn(["curator", "examiner", "historian"]) name!: string;
  @IsString() @Length(8, 120) password!: string;
}
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsInt() @Min(0) version!: number;
  @IsIn(["open", "authorise", "record", "revise", "submit", "publish"])
  action!: string;
  @IsOptional() @IsString() test?: string;
  @IsOptional() @IsIn(["yes", "no", "blank"]) answer?: string;
  @IsOptional() @IsString() reason?: string;
}
export type State = Position & {
  phase: string;
  version: number;
  pending: string;
  catalogue: string;
  model: string;
};
export function opening(): State {
  return {
    phase: "Sealed",
    version: 0,
    pending: "",
    budget: collection.budget,
    readings: [],
    catalogue: collectionVersion,
    model: modelVersion,
  };
}
export function decide(before: State, c: Command, actor: string) {
  const inputs: Record<string, string[]> = {
    open: [],
    authorise: ["test"],
    record: ["test", "answer"],
    revise: ["test", "answer", "reason"],
    submit: [],
    publish: [],
  };
  if (
    ["test", "answer", "reason"].some(
      (field) =>
        (c as any)[field] !== undefined && !inputs[c.action]?.includes(field),
    )
  )
    throw new BadRequestException("Payload does not match action");
  if (
    (before.catalogue && before.catalogue !== collectionVersion) ||
    (before.model && before.model !== modelVersion)
  )
    throw new ConflictException("Restore original catalogue/model release");
  const role =
    c.action === "record" || c.action === "revise"
      ? "examiner"
      : c.action === "publish"
        ? "historian"
        : "curator";
  if (actor !== role) throw new ForbiddenException();
  if (c.version !== before.version)
    throw new ConflictException("Version conflict");
  const s = structuredClone(before);
  if (s.phase === "Sealed" && c.action === "open") s.phase = "Study";
  else if (s.phase === "Study" && c.action === "authorise") {
    if (analyse(s.readings).verdict === "Conflict")
      throw new ConflictException("Resolve conflict first");
    const t = remaining(s).find((t) => t.id === c.test);
    if (!t) throw new BadRequestException("Inspection unavailable");
    s.pending = t.id;
    s.budget -= t.cost;
    s.phase = "Pending";
  } else if (s.phase === "Pending" && c.action === "record") {
    if (!c.answer || c.test !== s.pending)
      throw new BadRequestException("Check pending inspection");
    if (c.answer === "blank" && s.readings.some((r) => r.answer === "blank"))
      throw new ConflictException("Blank allowance already consumed");
    s.readings.push({ test: s.pending, answer: c.answer, revision: 1 });
    s.pending = "";
    s.phase = "Study";
  } else if (s.phase === "Study" && c.action === "revise") {
    const r = s.readings.find((x) => x.test === c.test);
    if (
      !r ||
      !c.answer ||
      !c.reason?.trim() ||
      r.answer === "blank" ||
      c.answer === "blank" ||
      r.answer === c.answer
    )
      throw new BadRequestException("Reading and reason required");
    r.answer = c.answer;
    r.revision++;
  } else if (c.action === "submit" && s.phase === "Study") s.phase = "Review";
  else if (c.action === "publish" && s.phase === "Review")
    s.phase = "Published";
  else throw new ConflictException("Action unavailable");
  s.version++;
  return s;
}
export function view(s: State) {
  if (
    (s.catalogue && s.catalogue !== collectionVersion) ||
    (s.model && s.model !== modelVersion)
  )
    throw new ConflictException("Archived release mismatch");
  const finding = analyse(s.readings);
  return {
    ...s,
    finding,
    available:
      s.phase === "Study" && finding.verdict !== "Conflict"
        ? remaining(s).map((t) => t.id)
        : [],
    usedPatches: collection.tests
      .filter(
        (t) => t.id === s.pending || s.readings.some((r) => r.test === t.id),
      )
      .flatMap((t) => t.patches),
  };
}
