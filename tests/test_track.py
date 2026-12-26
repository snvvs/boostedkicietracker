import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"collector"))
from track import live_status, RiotError, score, rank_data, attribute_lp, public_id, collect, new_state, QUEUES

def entry(lp=50,wins=10,losses=5,tier="EMERALD",division="II"):
    return {"tier":tier,"rank":division,"leaguePoints":lp,"wins":wins,"losses":losses}

def match(end=2000,win=True,remake=False):
    return {"id":"EUN1_1","end":end,"remake":remake,"participants":[{"id":"test","win":win}]}

class TrackTests(unittest.TestCase):
    def test_live_status(self):
        from unittest.mock import Mock
        api = Mock()
        api.get.return_value = {"gameId": 123, "gameQueueConfigId": 440, "participants": ["private"]}
        status = live_status(api, "eun1", "test")
        self.assertEqual(set(status), {"active", "queue", "checked"})
        self.assertTrue(status["active"])
        api.get.return_value = None
        self.assertFalse(live_status(api, "eun1", "test")["active"])
        api.get.side_effect = RiotError(403, "denied")
        self.assertIsNone(live_status(api, "eun1", "test"))

    def test_tier_crossing(self):
        old=rank_data(entry(92,tier="EMERALD",division="I"))
        new=rank_data(entry(18,tier="DIAMOND",division="IV"))
        self.assertEqual(score(new)-score(old),26)
    def test_master_grandmaster_same_scale(self):
        self.assertEqual(score(rank_data(entry(400,tier="MASTER"))),score(rank_data(entry(400,tier="GRANDMASTER"))))
    def test_exact_delta(self):
        self.assertEqual(attribute_lp(rank_data(entry()),rank_data(entry(76,11)),[match()],{"key":"test"},3000,1000),26)
    def test_multiple_matches_unknown(self):
        self.assertIsNone(attribute_lp(rank_data(entry()),rank_data(entry(76,11)),[match(),match()],{"key":"test"},3000,1000))
    def test_remake_unknown(self):
        self.assertIsNone(attribute_lp(rank_data(entry()),rank_data(entry(76,11)),[match(remake=True)],{"key":"test"},3000,1000))
    def test_outside_observation_unknown(self):
        self.assertIsNone(attribute_lp(rank_data(entry()),rank_data(entry(76,11)),[match(end=500)],{"key":"test"},3000,1000))
    def test_counters_mismatch_unknown(self):
        self.assertIsNone(attribute_lp(rank_data(entry()),rank_data(entry(76,12)),[match()],{"key":"test"},3000,1000))
    def test_loss(self):
        self.assertEqual(attribute_lp(rank_data(entry()),rank_data(entry(28,10,6)),[match(win=False)],{"key":"test"},3000,1000),-22)

class MockAPI:
    def __init__(self):self.round=0
    def get(self,region,path,query=None,optional=False):
        if "/spectator/" in path: return None
        if "/by-riot-id/" in path:
            return {"puuid":"test-private-puuid","gameName":"test","tagLine":"EUNE"}
        if "/ids" in path:
            if query["queue"]==420:return ["EUN1_2","EUN1_1"] if self.round else ["EUN1_1"]
            return []
        if "/matches/" in path:
            from track import now
            mid=path.split("/")[-1]
            return {"metadata":{"matchId":mid},"info":{"queueId":420,"gameStartTimestamp":now()-2000000,"gameEndTimestamp":now(),"gameDuration":1800,"gameVersion":"16.1.1","participants":[{"puuid":"test-private-puuid","teamId":100,"riotIdGameName":"test","riotIdTagline":"EUNE","championName":"Syndra","win":True}]}}
        if "/entries/by-puuid/" in path:
            return [dict(entry(76,11) if self.round else entry(),queueType="RANKED_SOLO_5x5")]
        raise AssertionError(path)

class CollectionTests(unittest.TestCase):
    def test_bootstrap_and_dedup(self):
        api=MockAPI();accounts=[{"id":"k1","riotId":"test#EUNE","platform":"eun1"}]
        state=collect(api,new_state(accounts),accounts)
        p=state["players"][0]
        self.assertEqual(p["key"],public_id("test-private-puuid"))
        self.assertEqual(p["queues"]["solo"]["matchIds"],["EUN1_1"])
        self.assertEqual(p["queues"]["solo"]["lpChanges"],{})
        self.assertIsNone(p["queues"]["flex"]["rank"])
        state=collect(api,state,accounts)
        self.assertEqual(len(state["matches"]),1)
        self.assertEqual(len(p["queues"]["solo"]["snapshots"]),1)
        self.assertNotIn("test-private-puuid",repr(state))

if __name__=="__main__":unittest.main()
