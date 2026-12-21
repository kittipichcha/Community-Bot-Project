import sys

print("scaffold" if "--health" in sys.argv[1:] else "no work performed")
