import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 15000 }).trim();
const repo = "https://github.com/cpinsai02-wq/segretaria.git";
// Per ambienti senza rete Git, il connettore comunica il riferimento appena letto.
const remote = process.env.SEGRETARIA_VERIFIED_MAIN ?? git("ls-remote", "--exit-code", repo, "refs/heads/main").split(/\s/)[0];
if (!/^[a-f0-9]{40}$/.test(remote)) throw Error("main non verificabile. Anteprima bloccata.");
if (existsSync(".git")) {
  git("merge-base", "--is-ancestor", remote, "HEAD");
} else if (!existsSync(".segretaria-base") || readFileSync(".segretaria-base","utf8").trim() !== remote) {
  throw Error("Snapshot assente o superato. Riallineare i sorgenti prima di procedere.");
}
console.log("Base verificata su main", remote);
export default remote;
