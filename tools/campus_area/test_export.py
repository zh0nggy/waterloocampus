"""Run with python -B tools/campus_area/test_export.py from the checkout root."""
import math
import unittest

from export import MAP, cameras, inventory, local_world, mask, segments


class AreaCoverage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.world = local_world()

    def test_coverage(self):
        self.assertEqual(set(MAP), {f"A{i:02}" for i in range(1, 29)})
        for area in MAP:
            with self.subTest(area=area):
                data = inventory(area, self.world)
                grid, cells = mask(data, 12)
                views = cameras(data)
                self.assertIn("plan", views)
                self.assertEqual(cells.shape, (grid["height"], grid["width"]))

                def covered(e, n):
                    x, y = math.floor(e)-grid["e"], math.floor(n)-grid["n"]
                    self.assertTrue(0 <= x < grid["width"] and 0 <= y < grid["height"])
                    self.assertTrue(cells[y, x])

                for building in data["buildings"]:
                    for ring in [building["faces"], *building["parts"]]:
                        for face in ring:
                            self.assertTrue(face["cameras"])
                            for key in face["cameras"]:
                                view = views[key]
                                self.assertEqual(view["feature"], building["id"])
                                covered(*view["target"])
                                x, y = view["eye"]
                                u, v = view["target"]
                                self.assertAlmostEqual(math.cos(view["yaw"] - math.atan2(x-u, v-y)), 1)

                for path, key, a, b in segments(data):
                    xe, yn = (b[0]-a[0])/math.dist(a,b), (b[1]-a[1])/math.dist(a,b)
                    for sign, point in [(1, a), (-1, b)]:
                        view = views[f"{key}-{int(sign < 0)}-0"]
                        self.assertAlmostEqual(-math.sin(view["yaw"]), sign*xe)
                        self.assertAlmostEqual(math.cos(view["yaw"]), sign*yn)
                        for side in [-1, 1]:
                            d = side * path["half_width_m"]
                            covered(point[0]-yn*d, point[1]+xe*d)


if __name__ == "__main__":
    unittest.main()
