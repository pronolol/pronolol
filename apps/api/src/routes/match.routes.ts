import { Router, Request, Response } from "express"
import { ZodError } from "zod"
import { GetMatchesQuerySchema } from "../dto/match.dto"
import {
  getMatches,
  getMatchById,
  getHeadToHead,
} from "../services/match.service"
import { predictionRouter } from "./prediction.routes"
import { auth } from "../lib/auth"

export const matchRouter = Router()

matchRouter.use("/:id/predictions", predictionRouter)

matchRouter.get("/", async (req: Request, res: Response) => {
  console.log("[Matches GET] Fetching matches with query:", req.query)
  try {
    const query = GetMatchesQuerySchema.parse(req.query)
    const session = await auth.api.getSession({ headers: req.headers })
    const matches = await getMatches(query, session?.user?.id)
    res.json(matches)
  } catch (error) {
    if (error instanceof ZodError) {
      return res
        .status(400)
        .json({ error: "Invalid query parameters", details: error.issues })
    }
    console.error("Error fetching matches:", error)
    res.status(500).json({ error: "Failed to fetch matches" })
  }
})

matchRouter.get("/:id", async (req: Request, res: Response) => {
  try {
    const session = await auth.api.getSession({ headers: req.headers })
    const match = await getMatchById(req.params.id, session?.user?.id)
    if (!match) return res.status(404).json({ error: "Match not found" })
    res.json(match)
  } catch (error) {
    console.error("Error fetching match:", error)
    res.status(500).json({ error: "Failed to fetch match" })
  }
})

matchRouter.get(
  "/:id/head-to-head",
  async (req: Request<{ id: string }>, res: Response) => {
    try {
      const headToHead = await getHeadToHead(req.params.id)
      if (!headToHead) return res.status(404).json({ error: "Match not found" })
      res.json(headToHead)
    } catch (error) {
      console.error("Error fetching head-to-head:", error)
      res.status(500).json({ error: "Failed to fetch head-to-head" })
    }
  }
)
